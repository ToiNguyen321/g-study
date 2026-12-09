import { Platform, TurboModuleRegistry } from 'react-native';

/** Old binaries show unsupported until rebuilt. Loading the SDK must not crash the existing study app. */
export async function notificationApi() {
  if (
    (Platform.OS !== 'ios' && Platform.OS !== 'android') ||
    !TurboModuleRegistry.get('NotifeeApiModule')
  )
    return null;
  return import('react-native-notify-kit');
}
export const reminderIds = [
  'gstudy.reminder.study',
  'gstudy.reminder.review',
] as const;
export const reminderChannel = 'gstudy.local-study.v1';
export const reminderCategory = 'gstudy.reminder.actions.v1';
export const reminderAction = 'gstudy.reminder.open';
export const reminderSource = 'gstudy.local-reminder.v1';
export const deviceTimeZone = () =>
  `${
    Intl.DateTimeFormat().resolvedOptions().timeZone
  }:${new Date().getTimezoneOffset()}`;
