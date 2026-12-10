import { translate } from '@/locales/i18n';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import WheelPicker from '@quidone/react-native-wheel-picker';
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

// Wheel animation is native; dispatch its settled value event, then confirm through the real sheet.
async function chooseHour(root: ReactTestInstance, id: string, hour: number) {
  const picker = root.findByType(WheelPicker);
  expect(
    picker.props.data.some((item: { value: number }) => item.value === hour),
  ).toBe(true);
  await act(async () => picker.props.onValueChanged({ item: { value: hour } }));
  await press(findNative(root, `${id}.confirm`)[0]);
}

// Real App/navigation/SQLite/service; native notification delivery alone is substituted.
it('requests once after reaching ready Home, preserves a failed window change, retries and disables the unified group', async () => {
  reset();
  const root = await render(<App />);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  // Flush the visibility frames, not an arbitrary elapsed delay.
  await act(async () => {
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(adapter.requestPermission).toHaveBeenCalledTimes(1);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(findNative(root, 'reminders.study.switch')[0].props.value).toBe(true);
  expect(findNative(root, 'reminders.review.switch')).toHaveLength(0);
  rejectSchedule(true);
  await press(findNative(root, 'reminders.study.endHour')[0]);
  await chooseHour(root, 'reminders.study.endHour', 20);
  expect(state.preferences?.studyReminderEndHour).toBe(20);
  expect(state.preferences?.studyReminderDailyLimit).toBe(3);
  expect(findNative(root, 'reminders.retry')).toHaveLength(1);
  rejectSchedule(false);
  await press(findNative(root, 'reminders.retry')[0]);
  expect(findNative(root, 'reminders.retry')).toHaveLength(0);
  await act(async () => {
    findNative(root, 'reminders.study.switch')[0].props.onChange({
      nativeEvent: { value: false },
    });
  });
  expect(state.preferences?.studyRemindersEnabled).toBe(false);
  expect(state.scheduledIds).toHaveLength(0);
  expect(findNative(root, 'reminders.frequency.high')).toHaveLength(0);
  expect(findNative(root, 'reminders.critical')).toHaveLength(1);
  expect(adapter.requestPermission).toHaveBeenCalledTimes(1);
});
it('permits explicit consent in Settings when automatic permission was previously attempted without a grant', async () => {
  reset({ hasAutoRequestedStudyNotificationPermission: true });
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
  await press(findNative(root, 'reminders.requestPermission')[0]);
  expect(findNative(root, 'reminders.consent')).toHaveLength(1);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
  await press(findNative(root, 'reminders.consent.confirm')[0]);
  expect(adapter.requestPermission).toHaveBeenCalledTimes(1);
  expect(state.permission).toBe('granted');
});

it('selects whole-hour windows, constrains both endpoints, persists equal hours and keeps selected hours after retry/reopen', async () => {
  reset({
    hasAutoRequestedStudyNotificationPermission: true,
    permission: 'granted',
  });
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(state.preferences?.studyReminderStartHour).toBe(8);
  expect(state.preferences?.studyReminderEndHour).toBe(21);
  expect(findNative(root, 'reminders.study.minute')).toHaveLength(0);
  await press(findNative(root, 'reminders.study.endHour')[0]);
  expect(findNative(root, 'reminders.study.endHour.option.7')).toHaveLength(0);
  await chooseHour(root, 'reminders.study.endHour', 10);
  expect(state.preferences?.studyReminderEndHour).toBe(10);
  await press(findNative(root, 'reminders.study.startHour')[0]);
  expect(findNative(root, 'reminders.study.startHour.option.11')).toHaveLength(
    0,
  );
  await chooseHour(root, 'reminders.study.startHour', 10);
  expect(state.preferences).toEqual(
    expect.objectContaining({
      studyReminderStartHour: 10,
      studyReminderEndHour: 10,
    }),
  );
  await press(findNative(root, 'reminders.study.endHour')[0]);
  expect(findNative(root, 'reminders.study.endHour.option.9')).toHaveLength(0);
  rejectSchedule(true);
  await chooseHour(root, 'reminders.study.endHour', 12);
  expect(findNative(root, 'reminders.retry')).toHaveLength(1);
  expect(state.preferences).toEqual(
    expect.objectContaining({
      studyReminderStartHour: 10,
      studyReminderEndHour: 12,
    }),
  );
  rejectSchedule(false);
  await press(findNative(root, 'reminders.retry')[0]);
  const back = root.findAll(
    n =>
      typeof n.type === 'string' &&
      n.props.accessibilityLabel === translate('common.back'),
  )[0];
  await press(back);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(state.preferences).toEqual(
    expect.objectContaining({
      studyReminderStartHour: 10,
      studyReminderEndHour: 12,
    }),
  );
});

it('hides permission recovery when reminders are off and restores it when enabled without re-requesting denied permission', async () => {
  reset({
    permission: 'denied',
    hasAutoRequestedStudyNotificationPermission: true,
  });
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  expect(findNative(root, 'reminders.openSettings')).toHaveLength(1);
  expect(findNative(root, 'reminders.frequency.high')).toHaveLength(0);
  expect(root.findAll(n => n.props.t18n === 'reminders.privacy')).toHaveLength(
    0,
  );
  await act(async () => {
    findNative(root, 'reminders.study.switch')[0].props.onChange({
      nativeEvent: { value: false },
    });
  });
  expect(findNative(root, 'reminders.openSettings')).toHaveLength(0);
  expect(findNative(root, 'reminders.study.startHour')).toHaveLength(0);
  expect(findNative(root, 'reminders.critical')).toHaveLength(1);
  await act(async () => {
    findNative(root, 'reminders.study.switch')[0].props.onChange({
      nativeEvent: { value: true },
    });
  });
  expect(findNative(root, 'reminders.openSettings')).toHaveLength(1);
  expect(adapter.requestPermission).not.toHaveBeenCalled();
});

it('keeps wheel changes as a draft until Done, discards Cancel and supports accessible bounded adjustments', async () => {
  reset({
    hasAutoRequestedStudyNotificationPermission: true,
    permission: 'granted',
  });
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.reminders')[0]);
  await press(findNative(root, 'reminders.study.startHour')[0]);
  const picker = root.findByType(WheelPicker);
  await act(async () => picker.props.onValueChanged({ item: { value: 12 } }));
  expect(state.preferences?.studyReminderStartHour).toBe(8);
  await press(findNative(root, 'reminders.study.startHour.cancel')[0]);
  expect(findNative(root, 'reminders.study.startHour.sheet')).toHaveLength(0);
  await press(findNative(root, 'reminders.study.startHour')[0]);
  const adjustable = findNative(
    root,
    'reminders.study.startHour.adjustable',
  )[0];
  expect(adjustable.props.accessibilityValue.now).toBe(8);
  await act(async () =>
    adjustable.props.onAccessibilityAction({
      nativeEvent: { actionName: 'decrement' },
    }),
  );
  expect(adjustable.props.accessibilityValue.now).toBe(7);
  await act(async () =>
    adjustable.props.onAccessibilityAction({
      nativeEvent: { actionName: 'decrement' },
    }),
  );
  expect(adjustable.props.accessibilityValue.now).toBe(7);
  await press(findNative(root, 'reminders.study.startHour.confirm')[0]);
  expect(state.preferences?.studyReminderStartHour).toBe(7);
});
