import { Platform } from 'react-native';
import { createNativeReminders } from '../native-reminders';
import {
  defaultReminders,
  buildReminderPlan,
} from '@/domain/reminders/reminders';
import { emptyReminderStore } from '../device-store';
import { reminderAction, reminderCategory } from '../notification-api';

let mockStored = { ...emptyReminderStore };
const mockSdk = {
  default: {
    getNotificationSettings: jest.fn(async () => ({
      authorizationStatus: 1,
      ios: { alert: 1 },
    })),
    getTriggerNotifications: jest.fn(async () => []),
    getTriggerNotificationIds: jest.fn(async () => []),
    cancelTriggerNotifications: jest.fn(async () => {}),
    cancelDisplayedNotifications: jest.fn(async () => {}),
    getNotificationCategories: jest.fn(async () => [
      { id: 'other.feature', actions: [] },
    ]),
    setNotificationCategories: jest.fn(async () => {}),
    createTriggerNotification: jest.fn(async () => 'scheduled'),
    createChannel: jest.fn(async () => 'channel'),
    isChannelCreated: jest.fn(async () => false),
  },
  AuthorizationStatus: { NOT_DETERMINED: -1, DENIED: 0 },
  IOSNotificationSetting: { DISABLED: 0 },
  AndroidImportance: { DEFAULT: 3 },
  AndroidVisibility: { PRIVATE: 0 },
  TriggerType: { TIMESTAMP: 0 },
  RepeatFrequency: { DAILY: 1 },
  AlarmType: { SET: 0 },
};
jest.mock('../notification-api', () => ({
  ...jest.requireActual('../notification-api'),
  notificationApi: async () => mockSdk,
}));
jest.mock('../device-store', () => ({
  emptyReminderStore: {
    preferences: null,
    pendingError: false,
    permissionAsked: false,
    zone: '',
  },
  reminderStore: {
    read: async () => mockStored,
    write: async (state: typeof mockStored) => {
      mockStored = state;
    },
  },
}));
const preferences = {
  ...defaultReminders({ ownerId: 'owner', languageProfileId: 'profile' }),
  dailyStudyEnabled: true,
};
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  mockStored = { ...emptyReminderStore };
});
it('registers a foreground review action on iOS without removing other feature categories', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  await createNativeReminders().configure(
    preferences,
    buildReminderPlan(preferences),
  );
  expect(mockSdk.default.setNotificationCategories).toHaveBeenCalledWith([
    { id: 'other.feature', actions: [] },
    {
      id: reminderCategory,
      actions: [{ id: reminderAction, title: 'Ôn tập', foreground: true }],
    },
  ]);
  expect(mockSdk.default.createTriggerNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      ios: expect.objectContaining({ categoryId: reminderCategory }),
      data: expect.objectContaining({ target: 'today', actionVersion: '1' }),
    }),
    expect.anything(),
  );
});
it('adds Android Review action that opens the app, retaining the daily body destination', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const p = { ...preferences, locale: 'en' as const };
  await createNativeReminders().configure(p, buildReminderPlan(p));
  expect(mockSdk.default.setNotificationCategories).not.toHaveBeenCalled();
  expect(mockSdk.default.createTriggerNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      android: expect.objectContaining({
        actions: [
          {
            title: 'Review',
            pressAction: { id: reminderAction, launchActivity: 'default' },
          },
        ],
      }),
      data: expect.objectContaining({ target: 'today' }),
    }),
    expect.anything(),
  );
});
