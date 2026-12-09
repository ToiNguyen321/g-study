import { Linking, Platform } from 'react-native';
import type {
  ReminderAdapter,
  ReminderPermission,
  ReminderSnapshot,
} from '@/domain/reminders/reminders';
import { buildReminderPlan } from '@/domain/reminders/reminders';
import { reminderStore } from './device-store';
import {
  deviceTimeZone,
  notificationApi,
  reminderChannel,
  reminderCategory,
  reminderAction,
  reminderIds,
  reminderSource,
} from './notification-api';

const unsupported: ReminderSnapshot = {
  preferences: null,
  permission: 'unsupported',
  scheduledIds: [],
  pendingError: false,
};
/** Calculates the next local calendar occurrence, including DST normalization. No fixed UTC offset or 24-hour arithmetic. */
export function nextReminderTime(time: string, now: Date): number {
  const [hour, minute] = time.split(':').map(Number);
  const date = new Date(now);
  date.setHours(hour, minute, 0, 0);
  if (date.getTime() <= now.getTime()) {
    date.setDate(date.getDate() + 1);
    date.setHours(hour, minute, 0, 0);
  }
  return date.getTime();
}
/** Owns only T23 IDs/channel; Firebase messages and other notification sources are never cancelled or interpreted here. */
export function createNativeReminders(): ReminderAdapter {
  async function permission(): Promise<ReminderPermission> {
    const sdk = await notificationApi();
    if (!sdk) return 'unsupported';
    const settings = await sdk.default.getNotificationSettings();
    if (settings.authorizationStatus === sdk.AuthorizationStatus.NOT_DETERMINED)
      return 'notDetermined';
    if (settings.authorizationStatus === sdk.AuthorizationStatus.DENIED) {
      const saved = await reminderStore.read();
      // Android may report denied before its first prompt. Never re-prompt after an explicit attempt.
      return Platform.OS === 'android' && !saved.permissionAsked
        ? 'notDetermined'
        : 'denied';
    }
    if (
      Platform.OS === 'android' &&
      (await sdk.default.isChannelCreated(reminderChannel)) &&
      (await sdk.default.isChannelBlocked(reminderChannel))
    )
      return 'denied';
    if (
      Platform.OS === 'ios' &&
      settings.ios.alert === sdk.IOSNotificationSetting.DISABLED
    )
      return 'denied';
    return 'granted';
  }
  async function read(): Promise<ReminderSnapshot> {
    const sdk = await notificationApi();
    if (!sdk) return unsupported;
    const saved = await reminderStore.read();
    const p = saved.preferences;
    const triggers = await sdk.default.getTriggerNotifications();
    const scheduledIds = triggers
      .filter(
        ({ notification }) =>
          p &&
          reminderIds.some(id => id === notification.id) &&
          notification.data?.source === reminderSource &&
          notification.data.ownerId === p.ownerId &&
          notification.data.languageProfileId === p.languageProfileId &&
          notification.data.revision === String(p.revision) &&
          notification.data.actionVersion === '1' &&
          buildReminderPlan(p).some(
            slot =>
              slot.id === notification.id &&
              notification.data?.localTime === slot.time,
          ),
      )
      .map(item => item.notification.id!);
    return {
      preferences: p,
      permission: await permission(),
      scheduledIds,
      pendingError: saved.pendingError,
    };
  }
  return {
    read,
    async requestPermission() {
      const sdk = await notificationApi();
      if (!sdk) return 'unsupported';
      if ((await permission()) !== 'notDetermined') return permission();
      const saved = await reminderStore.read();
      await reminderStore.write({ ...saved, permissionAsked: true });
      await sdk.default.requestPermission({
        alert: true,
        sound: true,
        badge: false,
        provisional: false,
      });
      return permission();
    },
    async configure(p, plan) {
      const sdk = await notificationApi();
      if (!sdk) return unsupported;
      const saved = await reminderStore.read();
      const current = await read();
      const ownedIds = (await sdk.default.getTriggerNotificationIds()).filter(
        id => reminderIds.some(owned => owned === id),
      );
      const expected = current.permission === 'granted' ? plan : [];
      // Rating/foreground reconciliations are normally no-ops. Do not clear a just-delivered
      // reminder or rewrite device files when scope, wall-clock zone and OS schedule still match.
      if (
        !saved.pendingError &&
        saved.zone === deviceTimeZone() &&
        JSON.stringify(saved.preferences) === JSON.stringify(p) &&
        ownedIds.length === expected.length &&
        expected.every(item => current.scheduledIds.includes(item.id))
      )
        return current;
      // Durable intent first. If the app is killed mid-change, foreground reconciliation retries safely.
      const intent = {
        ...saved,
        preferences: p,
        pendingError: true,
        zone: deviceTimeZone(),
      };
      await reminderStore.write(intent);
      try {
        await sdk.default.cancelTriggerNotifications([...reminderIds]);
        await sdk.default.cancelDisplayedNotifications([...reminderIds]);
        if (plan.length && (await permission()) === 'granted') {
          const actionTitle = p.locale === 'vi' ? 'Ôn tập' : 'Review';
          if (Platform.OS === 'ios') {
            const categories = await sdk.default.getNotificationCategories();
            await sdk.default.setNotificationCategories([
              ...categories.filter(
                category => category.id !== reminderCategory,
              ),
              {
                id: reminderCategory,
                actions: [
                  { id: reminderAction, title: actionTitle, foreground: true },
                ],
              },
            ]);
          }
          if (Platform.OS === 'android')
            await sdk.default.createChannel({
              id: reminderChannel,
              name: p.locale === 'vi' ? 'Nhắc học' : 'Study reminders',
              description:
                p.locale === 'vi'
                  ? 'Giờ học và ôn từ bạn đã chọn'
                  : 'Your chosen study and review times',
              importance: sdk.AndroidImportance.DEFAULT,
              visibility: sdk.AndroidVisibility.PRIVATE,
              sound: 'default',
              vibration: false,
            });
          for (const item of plan) {
            await sdk.default.createTriggerNotification(
              {
                id: item.id,
                title: item.title,
                body: item.body,
                data: {
                  source: reminderSource,
                  actionVersion: '1',
                  ownerId: p.ownerId,
                  languageProfileId: p.languageProfileId,
                  revision: String(p.revision),
                  target: item.target,
                  localTime: item.time,
                },
                android: {
                  channelId: reminderChannel,
                  smallIcon: 'ic_stat_gstudy',
                  pressAction: { id: 'default' },
                  actions: [
                    {
                      title: actionTitle,
                      pressAction: {
                        id: reminderAction,
                        launchActivity: 'default',
                      },
                    },
                  ],
                  autoCancel: true,
                  visibility: sdk.AndroidVisibility.PRIVATE,
                  showTimestamp: false,
                },
                ios: {
                  categoryId: reminderCategory,
                  sound: 'default',
                  foregroundPresentationOptions: {
                    banner: false,
                    list: false,
                    sound: false,
                    badge: false,
                  },
                },
              },
              {
                type: sdk.TriggerType.TIMESTAMP,
                timestamp: nextReminderTime(item.time, new Date()),
                repeatFrequency: sdk.RepeatFrequency.DAILY,
                alarmManager: { type: sdk.AlarmType.SET },
              },
            );
          }
        }
        await reminderStore.write({ ...intent, pendingError: false });
      } catch (cause) {
        // Roll back partial schedules, retain desired preferences and surface the original failure.
        try {
          await sdk.default.cancelTriggerNotifications([...reminderIds]);
        } catch {
          /* pendingError stays true; retry will cancel again. */
        }
        throw cause;
      }
      return read();
    },
    takeTap: () => reminderStore.takeTap(),
    async openSettings() {
      const sdk = await notificationApi();
      if (!sdk) return;
      if (Platform.OS === 'ios') await Linking.openSettings();
      else await sdk.default.openNotificationSettings(reminderChannel);
    },
  };
}

/** Clears only GStudy study/review notifications and device preferences; does not revoke OS permissions. */
export async function clearDeviceReminders() {
  const sdk = await notificationApi();
  if (sdk) {
    await sdk.default.cancelTriggerNotifications([...reminderIds]);
    await sdk.default.cancelDisplayedNotifications([...reminderIds]);
  }
  await reminderStore.reset();
}
