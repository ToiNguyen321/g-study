import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';
import { adapter, rejectSchedule, reset, state } from './reminder-fixture';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/infrastructure/reminders/native-reminders', () => ({
  createNativeReminders: () => require('./reminder-fixture').adapter,
}));
afterAll(() => mockConnection.close());

// App/navigation/service and SQLite are real; only native notification and database-open boundaries are substituted.
it('opens reminder settings off, asks consent before permission, preserves failed intent, then retries and disables', async () => {
  reset();
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(findNative(root, 'reminders.study.switch')[0].props.value).toBe(false);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
  await act(async () => {
    findNative(root, 'reminders.study.switch')[0].props.onChange({
      nativeEvent: { value: true },
    });
  });
  expect(findNative(root, 'reminders.consent')).toHaveLength(1);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
  rejectSchedule(true);
  await press(findNative(root, 'reminders.consent.confirm')[0]);
  expect(adapter.requestPermission).toHaveBeenCalledTimes(1);
  expect(state.preferences?.dailyStudyEnabled).toBe(true);
  expect(state.scheduledIds).toHaveLength(0);
  expect(findNative(root, 'reminders.retry')).toHaveLength(1);
  rejectSchedule(false);
  await press(findNative(root, 'reminders.retry')[0]);
  expect(state.scheduledIds).toEqual(['gstudy.reminder.study']);
  await act(async () => {
    findNative(root, 'reminders.study.switch')[0].props.onChange({
      nativeEvent: { value: false },
    });
  });
  expect(state.preferences?.dailyStudyEnabled).toBe(false);
  expect(state.scheduledIds).toHaveLength(0);
});
