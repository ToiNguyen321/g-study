import { buildReminderPlan } from '@/domain/reminders/planner';
import { context, now } from '@/domain/reminders/__test__/fixtures';
import { Platform } from 'react-native';
import { createNativeReminders } from '../native-reminders';
import { defaultReminders } from '@/domain/reminders/reminders';
import { emptyReminderStore } from '../device-store';
import { reminderAction, reminderCategory } from '../notification-api';

let mockStored = { ...emptyReminderStore };
const mockSdk = {
  default: {
    openNotificationSettings: jest.fn(async () => {}),
    requestPermission: jest.fn(async () => {}),
    getNotificationSettings: jest.fn(async () => ({
      authorizationStatus: 1,
      ios: { alert: 1 },
    })),
    getTriggerNotifications: jest.fn(async () => []),
    getDisplayedNotifications: jest.fn(async () => []),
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
  studyRemindersEnabled: true,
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
    buildReminderPlan(
      preferences,
      context({
        ownerId: preferences.ownerId,
        languageProfileId: preferences.languageProfileId,
      }),
      now,
    ),
  );
  expect(mockSdk.default.setNotificationCategories).toHaveBeenCalledWith([
    { id: 'other.feature', actions: [] },
    {
      id: `${reminderCategory}.translation`,
      actions: [
        { id: reminderAction, title: 'Làm bài dịch', foreground: true },
      ],
    },
  ]);
  expect(mockSdk.default.createTriggerNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      ios: expect.objectContaining({
        categoryId: `${reminderCategory}.translation`,
      }),
      data: expect.objectContaining({
        target: 'translation',
        actionVersion: '2',
      }),
    }),
    expect.anything(),
  );
});
it('adds Android Review action that opens the app, retaining the daily body destination', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const p = { ...preferences, locale: 'en' as const };
  await createNativeReminders().configure(
    p,
    buildReminderPlan(
      p,
      context({ ownerId: p.ownerId, languageProfileId: p.languageProfileId }),
      now,
    ),
  );
  expect(mockSdk.default.setNotificationCategories).not.toHaveBeenCalled();
  expect(mockSdk.default.createTriggerNotification).toHaveBeenCalledWith(
    expect.objectContaining({
      android: expect.objectContaining({
        actions: [
          {
            title: 'Làm bài dịch',
            pressAction: { id: reminderAction, launchActivity: 'default' },
          },
        ],
      }),
      data: expect.objectContaining({ target: 'translation' }),
    }),
    expect.anything(),
  );
});

it('does not consume the automatic permission opportunity when native settings fail before invocation', async () => {
  mockSdk.default.getNotificationSettings.mockRejectedValueOnce(
    new Error('SDK unavailable'),
  );
  await expect(
    createNativeReminders().requestPermission(() => true, true),
  ).rejects.toThrow();
  expect(mockStored.hasAutoRequestedStudyNotificationPermission).toBeFalsy();
  expect(mockSdk.default.requestPermission).not.toHaveBeenCalled();
});
it('aborts without consuming the opportunity when Home loses eligibility during the final async checks', async () => {
  mockSdk.default.getNotificationSettings.mockResolvedValueOnce({
    authorizationStatus: -1,
    ios: { alert: 1 },
  });
  await createNativeReminders().requestPermission(() => false, true);
  expect(mockStored.permissionAsked).toBe(false);
  expect(mockSdk.default.requestPermission).not.toHaveBeenCalled();
});

it('opens app notification settings after fresh denial when no reminder channel exists', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  mockSdk.default.getNotificationSettings.mockResolvedValueOnce({
    authorizationStatus: 0,
    ios: { alert: 0 },
  });
  await createNativeReminders().openSettings();
  expect(mockSdk.default.openNotificationSettings).toHaveBeenCalledWith(
    undefined,
  );
});
