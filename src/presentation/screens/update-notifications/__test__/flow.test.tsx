import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { studyReminders, notificationEvents } from '@/di/study-reminders';
import { createNoticeRepository } from '@/data/repositories/remote-updates/cache';
import { parseManifest } from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  render,
  press,
  findNative,
  findByRole,
  skipOnboarding,
} from '../../../../../test-utils/render';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';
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

test('Home badge opens durable news, read routes to Library discovery, and read news remains available after refresh', async () => {
  AppState.currentState = 'active';
  const m = parseManifest(remoteFixture('manifest'));
  m.app.ios = { latestVersion: '2.0.0', latestBuild: 2 };
  m.app.android = { latestVersion: '2.0.0', latestBuild: 2 };
  m.announcements = [
    {
      id: 'release-news',
      kind: 'news',
      publishedAt: '2026-12-09',
      vi: { title: 'Tin phát hành', message: 'Học liệu mới để bạn lựa chọn.' },
      en: {
        title: 'Release news',
        message: 'New learning content to choose from.',
      },
    },
  ];
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? JSON.stringify(m)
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
  await act(async () => {
    await localApp.remoteUpdates().refresh(true);
  });
  expect(
    findNative(root, 'home.notifications')[0].props.accessibilityLabel,
  ).toContain('3');
  expect(findNative(root, 'updates.app.banner')).toHaveLength(1);
  expect(
    findNative(root, 'updates.store')[0].props.accessibilityState.disabled,
  ).toBe(true);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(1);
  await press(findNative(root, 'updates.startup.open')[0]);
  expect(findNative(root, 'updates.notifications.screen')).toHaveLength(1);
  await press(findNative(root, 'updates.filter.news')[0]);
  expect(
    findNative(root, 'updates.notice.announcement:release-news'),
  ).toHaveLength(1);
  await press(
    findNative(root, 'updates.notice.open.announcement:release-news')[0],
  );
  expect(findNative(root, 'updates.notifications.screen')).toHaveLength(1);
  await press(findNative(root, 'updates.filter.learning-content')[0]);
  await press(
    findNative(root, 'updates.notice.open.assets:1:learning-content')[0],
  );
  expect(findNative(root, 'library.screen.root')).toHaveLength(1);
  expect(findNative(root, 'learning.catalog')).toHaveLength(1);
  const notices = createNoticeRepository(
    mockConnection.database,
    () => new Date(),
  );
  expect(
    (await notices.list()).find(n => n.id === 'announcement:release-news')
      ?.read,
  ).toBe(true);
  await press(
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate('home.title'),
    )!,
  );
  await press(findNative(root, 'home.notifications')[0]);
  // The earlier inbox remains mounted underneath the current stack route.
  const inbox = findNative(root, 'updates.notifications.screen').at(-1)!;
  await press(findNative(inbox, 'updates.readAll')[0]);
  expect((await notices.list()).every(n => n.read)).toBe(true);
  expect(findNative(inbox, 'updates.readAll')).toHaveLength(0);
  expect(
    findNative(root, 'updates.notice.dismiss.announcement:release-news'),
  ).toHaveLength(0);
  await act(async () => {
    await localApp.remoteUpdates().refresh(true);
  });
  expect(
    (await notices.list()).some(n => n.id === 'announcement:release-news'),
  ).toBe(true);
  await press(findNative(inbox, 'updates.filter.news')[0]);
  expect(
    findNative(inbox, 'updates.notice.announcement:release-news'),
  ).toHaveLength(1);
  await press(findNative(inbox, 'updates.filter.app')[0]);
  await press(findNative(inbox, 'updates.notice.open.app:ios:2.0.0')[0]);
  expect(findNative(root, 'updates.settings')).toHaveLength(1);
});
