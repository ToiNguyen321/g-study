import { AppState, Linking, Platform } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../../App';
import { createLocalApp } from '@/di/local-app';
import { studyReminders, notificationEvents } from '@/di/study-reminders';
import { parseManifest } from '@/domain/remote-updates/contract';
import { translate } from '@/locales/i18n';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { createUpdateRepository } from '@/data/repositories/remote-updates/cache';
import { openTestDatabase } from '../../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
  unmount,
} from '../../../../../../test-utils/render';
import { remoteFixture } from '../../../../../../test-utils/remote-update-fixtures';

let mockApp: ReturnType<typeof createLocalApp>;
let connection: ReturnType<typeof openTestDatabase>;
const mockNetwork = jest.fn<
  ReturnType<RemoteTransport>,
  Parameters<RemoteTransport>
>();
// Fresh production composition for every simulated process; only DB opening/transport/OS APIs are boundaries.
jest.mock('@/di/local-app', () => {
  const actual =
    jest.requireActual<typeof import('@/di/local-app')>('@/di/local-app');
  return {
    ...actual,
    get localApp() {
      return mockApp;
    },
  };
});
jest.mock('@/infrastructure/storage/learning-download', () => ({
  downloadLearningText: (...args: Parameters<RemoteTransport>) =>
    mockNetwork(...args),
}));

const now = () => new Date('2026-12-09T15:00:00Z');
function forceManifest() {
  const m = parseManifest(remoteFixture('manifest'));
  m.revision = 2;
  m.app.ios = {
    latestVersion: '1.0.2',
    latestBuild: 3,
    minSupportedVersion: '1.0.1',
    minSupportedBuild: 2,
    storeUrl: 'https://apps.apple.com/app/id123456789',
    forceUpdate: true,
  };
  m.app.android = {
    latestVersion: '1.0.2',
    latestBuild: 3,
    minSupportedVersion: '1.0.1',
    minSupportedBuild: 2,
    storeUrl:
      'https://play.google.com/store/apps/details?id=com.danik.gstudy.en',
    forceUpdate: true,
  };
  return m;
}
async function restartRuntime() {
  mockApp = createLocalApp(async () => connection.database, now);
  await mockApp.initialize();
  mockApp.remoteUpdates().setConnectivity(false);
}
beforeEach(async () => {
  connection = openTestDatabase();
  mockNetwork.mockReset().mockRejectedValue(new Error('offline'));
  AppState.currentState = 'active';
  jest.spyOn(studyReminders, 'reconcile').mockResolvedValue({
    preferences: null,
    permission: 'unsupported',
    scheduledIds: [],
    pendingError: false,
  });
  jest.spyOn(studyReminders, 'consumeTap').mockResolvedValue(null);
  jest.spyOn(notificationEvents, 'start').mockResolvedValue(undefined);
  jest.spyOn(notificationEvents, 'error').mockReturnValue(null);
  await restartRuntime();
});
afterEach(() => {
  jest.restoreAllMocks();
  connection.close();
});

test.each(['ios', 'android'] as const)(
  '%s blocks after kill/reopen offline, then a sufficient installed build unlocks with the force flag still cached',
  async platform => {
    jest.replaceProperty(Platform, 'OS', platform);
    await createUpdateRepository(connection.database).commitAppPolicy(
      JSON.stringify(forceManifest()),
      () => true,
    );
    await createUpdateRepository(connection.database).commit(
      {
        manifestRaw: JSON.stringify(forceManifest()),
        catalogRaw: remoteFixture('catalog'),
        lastSuccess: now().toISOString(),
      },
      null,
      () => true,
    );
    let root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
    expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
    expect(findNative(root, 'updates.required.assurance')).toHaveLength(1);
    expect(
      root.findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.children === 'GStudy English',
      ).length,
    ).toBeGreaterThan(0);
    expect(translate('updates.required.description')).toContain(
      'GStudy English',
    );
    expect(findNative(root, 'updates.required.version')[0].props.children).toBe(
      translate('updates.required.version').replace('%{version}', '1.0.2'),
    );
    expect(
      findNative(root, 'updates.required.store')[0].props.accessibilityLabel,
    ).toBe(translate('updates.required.updateAction'));
    expect(
      findNative(root, 'updates.required.retry')[0].props.accessibilityLabel,
    ).toBe(translate('updates.required.retryAction'));
    expect(findNative(root, 'onboarding.screen')).toHaveLength(0);
    expect(findNative(root, 'navigation.tab.home')).toHaveLength(0);
    const open = jest
      .spyOn(Linking, 'openURL')
      .mockRejectedValueOnce(new Error('offline'));
    await press(findNative(root, 'updates.required.store')[0]);
    expect(open).toHaveBeenCalledWith(forceManifest().app[platform]!.storeUrl);
    expect(findNative(root, 'updates.required.error')).toHaveLength(1);
    expect(findNative(root, 'updates.required.error')[0].props.children).toBe(
      translate('updates.required.storeError'),
    );
    expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
    await unmount(root);

    await restartRuntime();
    root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
    expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
    expect(mockNetwork).not.toHaveBeenCalled();
    await unmount(root);

    for (const build of ['2', '3']) {
      await restartRuntime();
      // The marketing version deliberately stays lower: enforcement must use native build only.
      root = await render(<App buildInfo={{ version: '1.0', build }} />);
      expect(findNative(root, 'updates.required.screen')).toHaveLength(0);
      await skipOnboarding(root);
      expect(findNative(root, 'home.screen.root')).toHaveLength(1);
      expect(findNative(root, 'updates.app.banner')).toHaveLength(
        build === '2' ? 1 : 0,
      );
      expect(
        JSON.parse(
          (await createUpdateRepository(connection.database).readAppPolicy())!,
        ).app[platform].forceUpdate,
      ).toBe(true);
      await unmount(root);
    }
  },
);

test('a newly downloaded mandatory policy replaces active navigation; offline retry keeps the block and only a verified newer revocation unlocks', async () => {
  const root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
  await skipOnboarding(root);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  const m = forceManifest();
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? JSON.stringify(m)
      : remoteFixture('catalog'),
  );
  await act(async () => {
    await mockApp.remoteUpdates().refresh(true);
  });
  expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
  expect(findNative(root, 'home.screen.root')).toHaveLength(0);
  mockNetwork.mockRejectedValue(new Error('offline'));
  await press(findNative(root, 'updates.required.retry')[0]);
  expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
  expect(findNative(root, 'updates.required.error')[0].props.children).toBe(
    translate('updates.required.checkError'),
  );
  m.revision++;
  m.app.ios!.forceUpdate = false;
  m.app.android!.forceUpdate = false;
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? JSON.stringify(m)
      : remoteFixture('catalog'),
  );
  await press(findNative(root, 'updates.required.retry')[0]);
  expect(findNative(root, 'updates.required.screen')).toHaveLength(0);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
});

test('policy read failure shows retry without exposing navigation; retry reads the saved block instead of bypassing it', async () => {
  await createUpdateRepository(connection.database).commitAppPolicy(
    JSON.stringify(forceManifest()),
    () => true,
  );
  const execute = connection.database.execute;
  let fail = true;
  jest
    .spyOn(connection.database, 'execute')
    .mockImplementation((sql, parameters) => {
      if (fail && sql.includes('FROM remote_app_update_policy'))
        return Promise.reject(new Error('storage'));
      return execute(sql, parameters);
    });
  const root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
  expect(findNative(root, 'updates.required.screen')).toHaveLength(1);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(0);
  expect(findNative(root, 'updates.required.store')).toHaveLength(0);
  fail = false;
  await press(findNative(root, 'updates.required.retry')[0]);
  expect(findNative(root, 'updates.required.store')).toHaveLength(1);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(0);
});
