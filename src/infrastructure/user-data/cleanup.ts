import { reminderContentUpdates } from '@/di/reminder-content';
import bundledReminderContent from '@/assets/study-reminders/reminder-content.vi.json';
import { reminderCatalogChanges } from '@/domain/reminders/catalog-state';
import nativeMedia from '@/specs/NativeGStudyMedia';
import { clearDeviceReminders } from '@/infrastructure/reminders/native-reminders';

/** Clears device-owned personal data only; native media roots are fixed and exclude models/dictionaries and external exports. Old binaries fail explicitly. */
export async function clearUserDeviceData() {
  if (typeof nativeMedia?.clearUserMedia !== 'function')
    throw new Error('User-data cleanup requires an updated binary.');
  reminderContentUpdates.invalidate();
  await clearDeviceReminders();
  reminderCatalogChanges.activate(bundledReminderContent);
  await nativeMedia.clearUserMedia();
}
