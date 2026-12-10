import type {
  ReminderAdapter,
  ReminderSnapshot,
} from '@/domain/reminders/reminders';
export let state: ReminderSnapshot = {
  preferences: null,
  permission: 'notDetermined',
  scheduledIds: [],
  pendingError: false,
};
export let failSchedule = false;
export function reset(patch: Partial<ReminderSnapshot> = {}) {
  state = {
    preferences: null,
    permission: 'notDetermined',
    scheduledIds: [],
    pendingError: false,
    ...patch,
  };
  failSchedule = false;
  jest.clearAllMocks();
}
export function rejectSchedule(value: boolean) {
  failSchedule = value;
}
export const adapter: ReminderAdapter = {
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
      pendingError: failSchedule,
      scheduledIds: failSchedule ? [] : plan.map(item => item.id),
    };
    if (failSchedule) throw new Error('Native scheduling failed');
    return state;
  }),
  takeTap: jest.fn(async () => null),
  openSettings: jest.fn(async () => {}),
};
