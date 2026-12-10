import { defaultReminders, reminderActive } from '../reminders';
import type {
  ReminderAdapter,
  ReminderPermission,
  ReminderSnapshot,
  ReminderTap,
} from '../reminders';
import { createStudyReminders } from '../service';
import { context, now, scope } from './fixtures';
function fixture() {
  let state: ReminderSnapshot = {
    preferences: null,
    permission: 'notDetermined',
    scheduledIds: [],
    pendingError: false,
  };
  let fail = false,
    tap: ReminderTap | null = null;
  const readContext = jest.fn(async () => context());
  const adapter: ReminderAdapter = {
    read: jest.fn(async () => state),
    requestPermission: jest.fn(
      async (eligible = () => true, automatic = false) => {
        if (!eligible()) return state.permission;
        state = {
          ...state,
          permission: 'granted',
          hasAutoRequestedStudyNotificationPermission: automatic,
        };
        return 'granted';
      },
    ),
    configure: jest.fn(async (preferences, plan) => {
      state = {
        ...state,
        preferences,
        scheduledIds:
          fail || state.permission !== 'granted' ? [] : plan.map(p => p.id),
        pendingError: fail,
      };
      if (fail) throw new Error('Schedule unavailable');
      return state;
    }),
    takeTap: jest.fn(async () => {
      const value = tap;
      tap = null;
      return value;
    }),
    openSettings: jest.fn(async () => {}),
  };
  return {
    adapter,
    service: createStudyReminders(adapter, readContext, () => now),
    readContext,
    state: () => state,
    fail: (v: boolean) => {
      fail = v;
    },
    permission: (permission: ReminderPermission) => {
      state = { ...state, permission };
    },
    tap: (v: ReminderTap) => {
      tap = v;
    },
  };
}
it('keeps fresh-install intent on without prompting or claiming authorization on hydration', async () => {
  const f = fixture();
  await f.service.reconcile(scope, 'vi');
  expect(f.state().preferences).toEqual(defaultReminders(scope));
  expect(f.adapter.requestPermission).not.toHaveBeenCalled();
  expect(reminderActive(f.state(), scope)).toBe(false);
});
it('prompts once only with a live Home guard and reconciles actual granted permission', async () => {
  const f = fixture();
  await f.service.autoRequest(scope, 'vi', () => false);
  expect(f.adapter.requestPermission).not.toHaveBeenCalled();
  await Promise.all([
    f.service.autoRequest(scope, 'vi', () => true),
    f.service.autoRequest(scope, 'vi', () => true),
  ]);
  expect(f.adapter.requestPermission).toHaveBeenCalledTimes(1);
  expect(f.state().scheduledIds.length).toBeGreaterThan(0);
});
it.each(['denied', 'unsupported'] as const)(
  'does not auto-request after %s',
  async permission => {
    const f = fixture();
    f.permission(permission);
    await f.service.autoRequest(scope, 'vi', () => true);
    expect(f.adapter.requestPermission).not.toHaveBeenCalled();
  },
);
it('persists enabled intent after denial, respects off and same-owner restore, retains opt-out across workspace changes', async () => {
  const f = fixture();
  f.permission('denied');
  await f.service.update(scope, 'vi', { studyRemindersEnabled: true });
  expect(f.state().preferences?.studyRemindersEnabled).toBe(true);
  await f.service.update(scope, 'vi', { studyRemindersEnabled: false });
  await f.service.autoRequest(scope, 'vi', () => true);
  expect(f.adapter.requestPermission).not.toHaveBeenCalled();
  await f.service.disableForRestore();
  await f.service.reconcile({ ownerId: 'new', languageProfileId: 'new' }, 'vi');
  expect(f.state().preferences?.studyRemindersEnabled).toBe(false);
});
it('keeps failed native scheduling intent and recovers with retry; off clears schedules', async () => {
  const f = fixture();
  f.permission('granted');
  f.fail(true);
  await expect(
    f.service.update(scope, 'vi', { studyReminderEndHour: 20 }),
  ).rejects.toThrow();
  expect(f.service.current().snapshot?.preferences?.studyReminderEndHour).toBe(
    20,
  );
  f.fail(false);
  await f.service.reconcile(scope, 'vi');
  expect(reminderActive(f.state(), scope)).toBe(true);
  await f.service.update(scope, 'vi', { studyRemindersEnabled: false });
  expect(f.state().scheduledIds).toEqual([]);
});
it('validates tap owner/revision/source/capability without starting learning', async () => {
  const f = fixture();
  f.permission('granted');
  await f.service.reconcile(scope, 'vi');
  const tap: ReminderTap = {
    ...scope,
    revision: 0,
    target: 'translation',
    materialId: 'material',
    segmentId: 'segment',
    contentVersion: 1,
  };
  f.tap(tap);
  expect(await f.service.consumeTap(scope, true)).toEqual(
    expect.objectContaining({ target: 'translation', segmentId: 'segment' }),
  );
  f.tap({ ...tap, contentVersion: 2 });
  expect(await f.service.consumeTap(scope, true)).toBe('today');
  f.tap({ ...tap, ownerId: 'other' });
  expect(await f.service.consumeTap(scope, true)).toBe('today');
  f.tap(tap);
  expect(await f.service.consumeTap(scope, false)).toBe('today');
  await f.service.disableForRestore();
  f.tap(tap);
  expect(await f.service.consumeTap(scope, true)).toBe('today');
});
it.each([
  [22, 23],
  [6, 10],
  [15, 10],
  [8.5, 20],
  [8, 21.5],
])(
  'rejects invalid/quiet/reversed window %s–%s before permission or mutation',
  async (startHour, endHour) => {
    const f = fixture();
    await expect(
      f.service.update(scope, 'vi', {
        studyReminderStartHour: startHour,
        studyReminderEndHour: endHour,
      }),
    ).rejects.toThrow();
    expect(f.adapter.configure).not.toHaveBeenCalled();
    expect(f.adapter.requestPermission).not.toHaveBeenCalled();
  },
);
