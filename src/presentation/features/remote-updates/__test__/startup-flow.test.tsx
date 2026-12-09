import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { studyReminders, notificationEvents } from '@/di/study-reminders';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { createNoticeRepository } from '@/data/repositories/remote-updates/cache';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  render,
  press,
  findNative,
  skipOnboarding,
} from '../../../../../test-utils/render';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';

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

test('cold start presents learning content once, routes its toast to discovery, and remount keeps unread inbox without another request or toast', async () => {
  const listeners = new Set<(state: 'active' | 'background') => void>();
  jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((type, listener) => {
      if (type === 'change') listeners.add(listener);
      return {
        remove: () => {
          listeners.delete(listener);
        },
      };
    });
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? remoteFixture('manifest')
      : remoteFixture('catalog'),
  );
  // Reminder scheduling is outside this flow; its native provider is unavailable in Jest.
  jest.spyOn(studyReminders, 'reconcile').mockResolvedValue({
    preferences: null,
    permission: 'unsupported',
    scheduledIds: [],
    pendingError: false,
  });
  jest.spyOn(studyReminders, 'consumeTap').mockResolvedValue(null);
  jest.spyOn(notificationEvents, 'start').mockResolvedValue(undefined);
  jest.spyOn(notificationEvents, 'error').mockReturnValue(null);
  const root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
  await skipOnboarding(root);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(1);
  expect(mockNetwork).toHaveBeenCalledTimes(2);
  const notices = createNoticeRepository(
    mockConnection.database,
    () => new Date(),
  );
  expect((await notices.list())[0].read).toBe(false);
  await press(findNative(root, 'updates.startup.open')[0]);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(0);
  expect(findNative(root, 'learning.catalog')).toHaveLength(1);

  await act(async () => {
    AppState.currentState = 'background';
    listeners.forEach(listener => listener('background'));
    AppState.currentState = 'active';
    listeners.forEach(listener => listener('active'));
    await localApp.remoteUpdates().checkAtStartup();
  });
  const reopened = await render(
    <App buildInfo={{ version: '1.0', build: '1' }} />,
  );
  expect(findNative(reopened, 'updates.startup.toast')).toHaveLength(0);
  expect(mockNetwork).toHaveBeenCalledTimes(2);
  await press(findNative(reopened, 'home.notifications')[0]);
  expect(
    findNative(reopened, 'updates.notice.assets:1:learning-content'),
  ).toHaveLength(1);
  expect((await notices.list())[0].read).toBe(false);
});
