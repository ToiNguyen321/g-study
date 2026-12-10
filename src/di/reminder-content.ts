import { createReminderContentUpdates } from '@/domain/reminders/remote-content';
import { reminderContentStore } from '@/infrastructure/reminders/device-store';
import { downloadLearningText } from '@/infrastructure/storage/learning-download';
/** Content-only branch of T30; no learning state or new manifest cadence. */
export const reminderContentUpdates = createReminderContentUpdates(
  reminderContentStore,
  downloadLearningText,
);
