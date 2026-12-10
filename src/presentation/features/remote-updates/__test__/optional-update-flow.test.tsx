import { AppState, Linking } from 'react-native';
import App from '../../../../../App';
import { createLocalApp } from '@/di/local-app';
import { studyReminders, notificationEvents } from '@/di/study-reminders';
import { parseManifest } from '@/domain/remote-updates/contract';
import { translate } from '@/locales/i18n';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
  unmount,
} from '../../../../../test-utils/render';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';

let mockApp: ReturnType<typeof createLocalApp>;
let connection: ReturnType<typeof openTestDatabase>;
let version = '1.0.1',
  build = 2,
  revision = 1;
let storeUrl: string | null = 'https://apps.apple.com/app/id123456789';
const mockNetwork = jest.fn<
  ReturnType<RemoteTransport>,
  Parameters<RemoteTransport>
>();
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
// App-version presentation remains independent of the optional content switch.
jest.mock('../use-updates', () => ({
  ...jest.requireActual<typeof import('../use-updates')>('../use-updates'),
  remoteUpdatesEnabled: false,
}));
async function startApp() {
  mockApp = createLocalApp(
    async () => connection.database,
    () => new Date('2026-12-09T15:00:00Z'),
  );
  await mockApp.initialize();
  const root = await render(
    <App buildInfo={{ version: '1.0.0', build: '1' }} />,
  );
  await skipOnboarding(root);
  return root;
}
beforeEach(() => {
  connection = openTestDatabase();
  version = '1.0.1';
  build = 2;
  revision = 1;
  storeUrl = 'https://apps.apple.com/app/id123456789';
  AppState.currentState = 'active';
  mockNetwork.mockReset().mockImplementation(async url => {
    if (!url.endsWith('manifest.json')) return remoteFixture('catalog');
    const manifest = parseManifest(remoteFixture('manifest'));
    manifest.revision = revision;
    manifest.app.ios = {
      latestVersion: version,
      latestBuild: build,
      storeUrl,
      forceUpdate: false,
    };
    return JSON.stringify(manifest);
  });
  jest.spyOn(studyReminders, 'reconcile').mockResolvedValue({
    preferences: null,
    permission: 'unsupported',
    scheduledIds: [],
    pendingError: false,
  });
  jest.spyOn(studyReminders, 'consumeTap').mockResolvedValue(null);
  jest.spyOn(notificationEvents, 'start').mockResolvedValue(undefined);
  jest.spyOn(notificationEvents, 'error').mockReturnValue(null);
});
afterEach(() => {
  jest.restoreAllMocks();
  connection.close();
});

test('Release suggests once per version, Later allows learning, and new builds of that version never repeat the popup across processes', async () => {
  let root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(1);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(0);
  expect(findNative(root, 'updates.optional.version')[0].props.children).toBe(
    translate('updates.required.version').replace('%{version}', '1.0.1'),
  );
  expect(
    root.findAll(node => node.props.t18n === 'updates.required.connection')
      .length,
  ).toBeGreaterThan(0);
  await press(findNative(root, 'updates.optional.later')[0]);
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  await unmount(root);
  root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  await unmount(root);
  build = 3;
  revision++;
  root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  await unmount(root);
  version = '1.0.2';
  build = 4;
  revision++;
  root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(1);
  await unmount(root);
});

test('Store failure stays recoverable and retry uses only the configured URL', async () => {
  const open = jest
    .spyOn(Linking, 'openURL')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(undefined);
  const root = await startApp();
  await press(findNative(root, 'updates.optional.store')[0]);
  expect(findNative(root, 'updates.optional.error')).toHaveLength(1);
  await press(findNative(root, 'updates.optional.store')[0]);
  expect(open).toHaveBeenLastCalledWith(storeUrl);
  expect(findNative(root, 'updates.optional.error')).toHaveLength(0);
  await press(findNative(root, 'updates.optional.later')[0]);
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  await unmount(root);
});

test('missing Store URL or failed metadata never interrupts learning with a popup', async () => {
  storeUrl = null;
  let root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  await unmount(root);
  mockNetwork.mockRejectedValue(new Error('offline'));
  root = await startApp();
  expect(findNative(root, 'updates.optional.prompt')).toHaveLength(0);
  await unmount(root);
});
