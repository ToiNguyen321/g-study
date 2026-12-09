import { createUserDataDeletionRepository } from '@/data/repositories/user-data/sqlite-user-data-deletion';
import { Alert, AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { createLocalApp } from '@/di/local-app';
import { studyReminders, notificationEvents } from '@/di/study-reminders';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  render,
  press,
  findNative,
  skipOnboarding,
  unmount,
} from '../../../../../test-utils/render';

let mockApp: ReturnType<typeof createLocalApp>;
let connection: ReturnType<typeof openTestDatabase>;
const cleanup = jest.fn<Promise<void>, []>();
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
  downloadLearningText: async () => {
    throw new Error('offline');
  },
}));
beforeEach(async () => {
  connection = openTestDatabase();
  cleanup.mockReset().mockResolvedValue(undefined);
  mockApp = createLocalApp(
    async () => connection.database,
    () => new Date('2026-12-10T01:00:00Z'),
    cleanup,
  );
  await mockApp.initialize();
  mockApp.remoteUpdates().setConnectivity(false);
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
});
afterEach(() => {
  jest.restoreAllMocks();
  connection.close();
});
async function openDeletion() {
  const root = await render(<App buildInfo={{ version: '1.0', build: '1' }} />);
  await skipOnboarding(root);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.data.delete')[0]);
  return root;
}
async function confirmDelete(root: Awaited<ReturnType<typeof render>>) {
  const alert = jest.spyOn(Alert, 'alert');
  await press(findNative(root, 'userData.delete')[0]);
  const buttons = alert.mock.calls.at(-1)?.[2];
  const confirm = buttons?.find(
    b => b.text === translate('userData.confirmAction'),
  );
  expect(confirm).toBeDefined();
  await act(async () => {
    confirm?.onPress?.();
  });
}

test('Settings → deletion → backup/back and cancel preserve data; explicit confirmation deletes it and starts a fresh onboarding', async () => {
  const before = await mockApp.initialize();
  if (before.kind === 'left') throw before.error;
  const workspace = before.value;
  await mockApp
    .library({
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    })
    .save(
      { title: 'Private lesson', tags: [], sourceText: 'A private sentence.' },
      null,
    );
  const root = await openDeletion();
  expect(findNative(root, 'userData.screen')).toHaveLength(1);
  await press(findNative(root, 'userData.backup')[0]);
  expect(findNative(root, 'backup.screen.root')).toHaveLength(1);
  await press(findNative(root, 'backup.header.back')[0]);
  const alert = jest.spyOn(Alert, 'alert');
  await press(findNative(root, 'userData.delete')[0]);
  await act(async () => {
    alert.mock.calls
      .at(-1)?.[2]
      ?.find(b => b.style === 'cancel')
      ?.onPress?.();
  });
  expect(cleanup).not.toHaveBeenCalled();
  expect(
    (await connection.database.execute('SELECT title FROM materials')).rows,
  ).toEqual([{ title: 'Private lesson' }]);
  await confirmDelete(root);
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(1);
  expect(findNative(root, 'userData.screen')).toHaveLength(0);
  expect(
    (await connection.database.execute('SELECT title FROM materials')).rows,
  ).toEqual([]);
  expect(
    (await connection.database.execute('SELECT id FROM local_profiles')).rows[0]
      .id,
  ).not.toBe(workspace.profile.id);
  await unmount(root);
});

test('a partial cleanup blocks navigation, retry finishes cleanup and only then exposes the new onboarding', async () => {
  cleanup.mockRejectedValueOnce(new Error('file locked'));
  const root = await openDeletion();
  await confirmDelete(root);
  expect(findNative(root, 'userData.deleting.screen')).toHaveLength(1);
  expect(findNative(root, 'userData.status.title')[0].props.children).toBe(
    translate('userData.failedTitle'),
  );
  expect(
    findNative(root, 'userData.status.description')[0].props.children,
  ).toBe(translate('userData.failed'));
  expect(findNative(root, 'navigation.tab.home')).toHaveLength(0);
  expect(
    (await connection.database.execute('SELECT * FROM user_data_deletion'))
      .rows,
  ).toHaveLength(1);
  await press(findNative(root, 'userData.retry')[0]);
  expect(cleanup).toHaveBeenCalledTimes(2);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(1);
  expect(
    (await connection.database.execute('SELECT * FROM user_data_deletion'))
      .rows,
  ).toEqual([]);
  await unmount(root);
});

test('interrupted deletion at boot shows the same recovery UI and retry completes cleanup before onboarding', async () => {
  await createUserDataDeletionRepository(connection.database).begin();
  cleanup.mockRejectedValueOnce(new Error('file locked'));
  const root = await render(<App />);
  expect(findNative(root, 'userData.status.title')[0].props.children).toBe(
    translate('userData.failedTitle'),
  );
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(0);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(0);
  await press(findNative(root, 'userData.retry')[0]);
  expect(findNative(root, 'onboarding.screen')).toHaveLength(1);
  expect(
    (await connection.database.execute('SELECT * FROM user_data_deletion'))
      .rows,
  ).toEqual([]);
  await unmount(root);
});

test('while deletion is running, the status shows progress and never offers retry or learner navigation', async () => {
  let finish: () => void = () => {};
  cleanup.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const root = await openDeletion();
  await confirmDelete(root);
  expect(findNative(root, 'userData.status.title')[0].props.children).toBe(
    translate('userData.deleting'),
  );
  expect(findNative(root, 'userData.retry')).toHaveLength(0);
  expect(findNative(root, 'navigation.tab.home')).toHaveLength(0);
  await act(async () => finish());
  expect(findNative(root, 'onboarding.screen')).toHaveLength(1);
  await unmount(root);
});
