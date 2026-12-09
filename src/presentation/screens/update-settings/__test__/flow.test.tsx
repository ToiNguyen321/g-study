import { AppState } from 'react-native';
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
  const root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
  await skipOnboarding(root);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  expect(findNative(root, 'updates.app.banner')).toHaveLength(0);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  const appInformation = findNative(root, 'settings.appInfo')[0];
  expect(findNative(appInformation, 'settings.updates')).toHaveLength(1);
  expect(findNative(root, 'settings.updates')).toHaveLength(1);
  await press(findNative(appInformation, 'settings.updates')[0]);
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
});
