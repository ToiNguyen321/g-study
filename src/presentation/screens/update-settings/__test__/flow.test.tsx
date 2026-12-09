import { AppState, Linking, Platform } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  render,
  press,
  findNative,
  skipOnboarding,
} from '../../../../../test-utils/render';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { parseManifest } from '@/domain/remote-updates/contract';
import { Text as NativeText } from 'react-native';
import { translate } from '@/locales/i18n';

const mockConnection = openTestDatabase();
const mockNetwork = jest.fn<
  ReturnType<RemoteTransport>,
  Parameters<RemoteTransport>
>();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/infrastructure/storage/learning-download', () => ({
  downloadLearningText: (...args: Parameters<RemoteTransport>) =>
    mockNetwork(...args),
}));
afterAll(() => mockConnection.close());
afterEach(() => jest.restoreAllMocks());

test('Home stays usable during a pending request; Settings manual retry keeps cached content and has no opt-out setting', async () => {
  AppState.currentState = 'active';
  let finish!: (raw: string) => void;
  mockNetwork.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? remoteFixture('manifest')
      : remoteFixture('catalog'),
  );
  const root = await render(
    <App buildInfo={{ version: '1.0.0', build: '1' }} />,
  );
  await skipOnboarding(root);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  expect(findNative(root, 'updates.app.banner')).toHaveLength(0);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  const appInformation = findNative(root, 'settings.appInfo')[0];
  expect(findNative(appInformation, 'settings.updates')).toHaveLength(1);
  expect(findNative(root, 'settings.updates')).toHaveLength(1);
  await press(findNative(appInformation, 'settings.updates')[0]);
  expect(findNative(root, 'updates.installed.version')[0].props.children).toBe(
    '1.0.0',
  );
  expect(
    findNative(root, 'updates.check')[0].props.accessibilityState.busy,
  ).toBe(true);
  await act(async () => {
    finish(remoteFixture('manifest'));
    await localApp.remoteUpdates().refresh(true);
  });
  expect(
    findNative(root, 'updates.check')[0].props.accessibilityState.busy,
  ).toBe(false);
  expect(findNative(root, 'updates.autoCheck')).toHaveLength(0);
  mockNetwork.mockRejectedValueOnce(new Error('offline'));
  await press(findNative(root, 'updates.check')[0]);
  expect(findNative(root, 'updates.error')).toHaveLength(1);
  expect(localApp.remoteUpdates().getSnapshot().catalog?.items).toHaveLength(
    30,
  );

  // The actual Settings screen consumes newly downloaded metadata, with only OS navigation faked.
  const manifest = parseManifest(remoteFixture('manifest'));
  manifest.revision = 2;
  manifest.app.ios = {
    latestVersion: '2.0.0',
    latestBuild: 2,
    storeUrl: 'https://apps.apple.com/vn/app/gstudy-english/id123456789',
  };
  manifest.app.android = {
    latestVersion: '2.0.0',
    latestBuild: 2,
    storeUrl:
      'https://play.google.com/store/apps/details?id=com.danik.gstudy.en',
  };
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? JSON.stringify(manifest)
      : remoteFixture('catalog'),
  );
  await press(findNative(root, 'updates.check')[0]);
  const settings = findNative(root, 'updates.settings')[0];
  expect(findNative(settings, 'updates.app.version')[0].props.children).toBe(
    '2.0.0',
  );
  expect(
    findNative(settings, 'updates.store')[0].props.accessibilityState.disabled,
  ).toBe(false);
  const open = jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValueOnce(new Error('store unavailable'));
  await press(findNative(settings, 'updates.store')[0]);
  const release =
    Platform.OS === 'ios' ? manifest.app.ios : manifest.app.android;
  expect(open).toHaveBeenLastCalledWith(release.storeUrl);
  expect(
    settings
      .findAllByType(NativeText)
      .some(node => node.props.children === translate('updates.cachedError')),
  ).toBe(true);
  open.mockResolvedValue(undefined);
  await press(findNative(settings, 'updates.store')[0]);
  expect(
    settings
      .findAllByType(NativeText)
      .some(node => node.props.children === translate('updates.cachedError')),
  ).toBe(false);

  manifest.revision = 3;
  release.storeUrl =
    Platform.OS === 'ios'
      ? 'https://apps.apple.com/app/id987654321'
      : 'https://play.google.com/store/apps/details?id=com.danik.gstudy.en&hl=vi';
  await press(findNative(root, 'updates.check')[0]);
  await press(findNative(settings, 'updates.store')[0]);
  expect(open).toHaveBeenLastCalledWith(release.storeUrl);
});
