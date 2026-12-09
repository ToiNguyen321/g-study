import {
  buildReminderPlan,
  defaultReminders,
  reminderActive,
} from '../reminders';
import type {
  ReminderAdapter,
  ReminderPermission,
  ReminderSnapshot,
  ReminderTap,
} from '../reminders';
import { createStudyReminders } from '../service';

const scope = { ownerId: 'owner-a', languageProfileId: 'profile-a' };
function fixture() {
  let state: ReminderSnapshot = {
    preferences: null,
    permission: 'notDetermined',
    scheduledIds: [],
    pendingError: false,
  };
  let nextPermission: ReminderPermission = 'granted';
  let fail = false;
  let tap: ReminderTap | null = null;
  const adapter: ReminderAdapter = {
    read: jest.fn(async () => state),
    requestPermission: jest.fn(async () => {
      state = { ...state, permission: nextPermission };
      return nextPermission;
    }),
    configure: jest.fn(async (preferences, plan) => {
      state = { ...state, preferences, scheduledIds: [], pendingError: fail };
      if (fail) throw new Error('Schedule unavailable');
      if (state.permission === 'granted')
        state.scheduledIds = plan.map(item => item.id);
      return state;
    }),
    takeTap: jest.fn(async () => {
      const current = tap;
      tap = null;
      return current;
    }),
    openSettings: jest.fn(async () => {}),
  };
  return {
    adapter,
    service: createStudyReminders(adapter),
    state: () => state,
    permission: (p: ReminderPermission) => {
      nextPermission = p;
      state = { ...state, permission: p };
    },
    fail: (value: boolean) => {
      fail = value;
    },
    tap: (value: ReminderTap) => {
      tap = value;
    },
  };
}

describe('device-local study reminder flow', () => {
  it('starts off, never prompts on reconciliation and merges equal daily times into one private reminder', async () => {
    const f = fixture();
    await f.service.reconcile(scope, 'vi');
    expect(f.adapter.requestPermission).not.toHaveBeenCalled();
    expect(f.state().scheduledIds).toEqual([]);
    await f.service.update(scope, 'vi', { dailyStudyEnabled: true });
    await f.service.update(scope, 'vi', {
      reviewEnabled: true,
      reviewLocalTime: '20:00',
    });
    expect(f.state().scheduledIds).toEqual(['gstudy.reminder.study']);
    const plan = buildReminderPlan(f.state().preferences!);
    expect(plan[0].target).toBe('today');
    expect(plan[0].body).not.toMatch(/\d/);
    expect(reminderActive(f.state(), scope)).toBe(true);
  });
  it('does not persist a new enabled preference after denied permission, and never loops the OS prompt', async () => {
    const f = fixture();
    f.permission('denied');
    await f.service.update(scope, 'en', { dailyStudyEnabled: true });
    expect(f.adapter.requestPermission).not.toHaveBeenCalled();
    expect(f.state().preferences).toBeNull();
    expect(reminderActive(f.state(), scope)).toBe(false);
  });
  it('keeps enabled intent after scheduling failure, retry recovers and off cancels only its finite schedule', async () => {
    const f = fixture();
    f.permission('granted');
    f.fail(true);
    await expect(
      f.service.update(scope, 'en', { reviewEnabled: true }),
    ).rejects.toThrow('Schedule unavailable');
    expect(f.service.current().snapshot?.preferences?.reviewEnabled).toBe(true);
    expect(reminderActive(f.state(), scope)).toBe(false);
    f.fail(false);
    await f.service.reconcile(scope, 'en');
    expect(f.state().scheduledIds).toEqual(['gstudy.reminder.review']);
    await f.service.update(scope, 'en', { reviewEnabled: false });
    expect(f.state().scheduledIds).toEqual([]);
  });
  it('turns reminders off across same-owner restore and rejects stale notification revisions and owners', async () => {
    const f = fixture();
    f.permission('granted');
    await f.service.update(scope, 'vi', { reviewEnabled: true });
    const revision = f.state().preferences!.revision;
    f.tap({ ...scope, revision, target: 'review' });
    expect(await f.service.consumeTap(scope, true)).toBe('review');
    expect(await f.service.consumeTap(scope, true)).toBeNull();
    await f.service.disableForRestore();
    expect(f.state().preferences?.reviewEnabled).toBe(false);
    f.tap({ ...scope, revision, target: 'review' });
    expect(await f.service.consumeTap(scope, true)).toBe('today');
    await f.service.reconcile(
      { ownerId: 'new-owner', languageProfileId: 'new-profile' },
      'vi',
    );
    expect(f.state().scheduledIds).toEqual([]);
  });
  it('opens Review from an explicit action on a valid daily slot, preserving stale/disabled/capability guards', async () => {
    const f = fixture();
    f.permission('granted');
    await f.service.update(scope, 'vi', { dailyStudyEnabled: true });
    const revision = f.state().preferences!.revision;
    f.tap({ ...scope, revision, target: 'today' });
    expect(await f.service.consumeTap(scope, true)).toBe('today');
    f.tap({ ...scope, revision, target: 'today', openReview: true });
    expect(await f.service.consumeTap(scope, true)).toBe('review');
    f.tap({ ...scope, revision, target: 'today', openReview: true });
    expect(await f.service.consumeTap(scope, false)).toBe('today');
    await f.service.update(scope, 'vi', { dailyStudyEnabled: false });
    f.tap({ ...scope, revision, target: 'today', openReview: true });
    expect(await f.service.consumeTap(scope, true)).toBe('today');
  });
  it('rejects invalid local times before prompting or writing', async () => {
    const f = fixture();
    await expect(
      f.service.update(scope, 'vi', {
        dailyStudyEnabled: true,
        dailyStudyLocalTime: '24:01',
      }),
    ).rejects.toThrow();
    expect(f.adapter.requestPermission).not.toHaveBeenCalled();
    expect(f.adapter.configure).not.toHaveBeenCalled();
    expect(
      buildReminderPlan({
        ...defaultReminders(scope),
        dailyStudyEnabled: true,
        reviewEnabled: true,
      }),
    ).toHaveLength(2);
  });
});
