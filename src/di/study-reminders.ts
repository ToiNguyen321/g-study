import { readReminderContext } from './reminder-context';
import { createStudyReminders } from '@/domain/reminders/service';
import { createNativeReminders } from '@/infrastructure/reminders/native-reminders';
import {
  notificationEventError,
  registerNotificationEvents,
  subscribeReminderTaps,
  subscribeExternalNotificationTaps,
  takeExternalNotificationTap,
} from '@/infrastructure/notifications/events';

/** One serial queue owns device-local reminder reconciliation, preferences and restore cancellation. */
export const studyReminders = createStudyReminders(
  createNativeReminders(),
  readReminderContext,
);
/** App-level SDK event registration is centralized so future Firebase integration shares the same dispatcher. */
export const notificationEvents = {
  start: registerNotificationEvents,
  subscribeReminderTaps,
  error: notificationEventError,
  subscribeExternalTaps: subscribeExternalNotificationTaps,
  takeExternalTap: takeExternalNotificationTap,
};
