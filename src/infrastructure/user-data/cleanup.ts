import nativeMedia from '@/specs/NativeGStudyMedia';
import { clearDeviceReminders } from '@/infrastructure/reminders/native-reminders';

/** Clears device-owned personal data only; native media roots are fixed and exclude models/dictionaries and external exports. Old binaries fail explicitly. */
export async function clearUserDeviceData() {
  if (typeof nativeMedia?.clearUserMedia !== 'function')
    throw new Error('User-data cleanup requires an updated binary.');
  await clearDeviceReminders();
  await nativeMedia.clearUserMedia();
}
