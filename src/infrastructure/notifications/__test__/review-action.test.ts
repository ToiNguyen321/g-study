import { registerNotificationEvents } from '../events';
import { reminderStore } from '@/infrastructure/reminders/device-store';
import {
  reminderAction,
  reminderSource,
} from '@/infrastructure/reminders/notification-api';
import type { Event } from 'react-native-notify-kit';
let mockForeground: (event: Event) => void;
let mockBackground: (event: Event) => Promise<void>;
jest.mock('@/infrastructure/reminders/notification-api', () => ({
  ...jest.requireActual('@/infrastructure/reminders/notification-api'),
  notificationApi: async () => ({
    EventType: { PRESS: 1, ACTION_PRESS: 2 },
    default: {
      onForegroundEvent: (handler: typeof mockForeground) => {
        mockForeground = handler;
      },
      onBackgroundEvent: (handler: typeof mockBackground) => {
        mockBackground = handler;
      },
      getInitialNotification: async () => null,
    },
  }),
}));
jest.mock('@/infrastructure/reminders/device-store', () => ({
  reminderStore: { saveTap: jest.fn(async () => {}) },
}));
it('captures only the owned review action, preserving original slot target for service validation', async () => {
  await registerNotificationEvents();
  const notification = {
    id: 'gstudy.reminder.study',
    data: {
      source: reminderSource,
      ownerId: 'owner',
      languageProfileId: 'profile',
      revision: '1',
      target: 'today',
    },
  };
  await mockBackground({
    type: 2,
    detail: { notification, pressAction: { id: reminderAction } },
  });
  expect(reminderStore.saveTap).toHaveBeenLastCalledWith({
    ownerId: 'owner',
    languageProfileId: 'profile',
    revision: 1,
    target: 'today',
    openReview: true,
    materialId: undefined,
    segmentId: undefined,
    contentVersion: undefined,
  });
  jest.mocked(reminderStore.saveTap).mockClear();
  mockForeground({
    type: 2,
    detail: { notification, pressAction: { id: 'unowned' } },
  });
  await Promise.resolve();
  expect(reminderStore.saveTap).not.toHaveBeenCalled();
  await mockBackground({ type: 1, detail: { notification } });
  expect(reminderStore.saveTap).toHaveBeenLastCalledWith(
    expect.objectContaining({ target: 'today', openReview: false }),
  );
});
