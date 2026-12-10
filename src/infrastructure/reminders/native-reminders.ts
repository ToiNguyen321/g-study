import { Linking, Platform } from 'react-native';
import type {
  ReminderAdapter,
  ReminderPermission,
  ReminderSnapshot,
} from '@/domain/reminders/reminders';
import { reminderStore } from './device-store';
import {
  deviceTimeZone,
  notificationApi,
  reminderChannel,
  reminderCategory,
  reminderAction,
  isReminderId,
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
      return Platform.OS === 'android' &&
        Number(Platform.Version) >= 33 &&
        !saved.permissionAsked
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
          isReminderId(notification.id) &&
          notification.data?.source === reminderSource &&
          notification.data.ownerId === p.ownerId &&
          notification.data.languageProfileId === p.languageProfileId &&
          notification.data.revision === String(p.revision) &&
          notification.data.actionVersion === '2',
      )
      .map(item => item.notification.id!);
    return {
      preferences: p,
      permission: await permission(),
      scheduledIds,
      pendingError: saved.pendingError,
      selections: saved.selections ?? [],
      hasAutoRequestedStudyNotificationPermission:
        saved.hasAutoRequestedStudyNotificationPermission,
    };
  }
  return {
    read,
    async requestPermission(eligible = () => true, automatic = false) {
      const sdk = await notificationApi();
      if (!sdk) return 'unsupported';
      const status = await permission();
      if (status !== 'notDetermined') return status;
      if (typeof sdk.default.requestPermission !== 'function')
        throw new Error('Permission request unavailable.');
      const saved = await reminderStore.read();
      if (
        !eligible() ||
        (automatic && saved.hasAutoRequestedStudyNotificationPermission)
      )
        return status;
      // Mark before invoking, then re-check focus after storage I/O. Losing eligibility does not consume a prompt.
      await reminderStore.write({
        ...saved,
        permissionAsked: true,
        hasAutoRequestedStudyNotificationPermission:
          automatic || saved.hasAutoRequestedStudyNotificationPermission,
      });
      if (!eligible()) {
        await reminderStore.write(saved);
        return status;
      }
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
        id => isReminderId(id),
      );
      const signature = JSON.stringify(plan);
      const expected = current.permission === 'granted' ? plan : [];
      // Rating/foreground reconciliations are normally no-ops. Do not clear a just-delivered
      // reminder or rewrite device files when scope, wall-clock zone and OS schedule still match.
      if (
        !saved.pendingError &&
        saved.zone === deviceTimeZone() &&
        JSON.stringify(saved.preferences) === JSON.stringify(p) &&
        saved.planSignature === signature &&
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
        planSignature: signature,
        selections: [
          ...(saved.preferences?.ownerId === p.ownerId &&
          saved.preferences.languageProfileId === p.languageProfileId
            ? (saved.selections ?? []).filter(
                item =>
                  item.at <= Date.now() && item.at >= Date.now() - 7 * 86400000,
              )
            : []),
          ...expected.map(({ id, at, templateId, scenario, target }) => ({
            id,
            at,
            templateId,
            scenario,
            target,
          })),
        ].slice(-80),
      };
      await reminderStore.write(intent);
      const sameOwner =
        saved.preferences?.ownerId === p.ownerId &&
        saved.preferences?.languageProfileId === p.languageProfileId;
      try {
        if (
          !sameOwner ||
          !p.studyRemindersEnabled ||
          current.permission !== 'granted'
        )
          await sdk.default.cancelTriggerNotifications(ownedIds);
        if (
          !p.studyRemindersEnabled ||
          (saved.preferences &&
            (saved.preferences.ownerId !== p.ownerId ||
              saved.preferences.languageProfileId !== p.languageProfileId))
        ) {
          const displayed = await sdk.default.getDisplayedNotifications();
          await sdk.default.cancelDisplayedNotifications(
            displayed.map(item => item.id).filter(isReminderId),
          );
        }
        if (plan.length && (await permission()) === 'granted') {
          if (Platform.OS === 'ios') {
            const categories = await sdk.default.getNotificationCategories();
            const unique = [
              ...new Map(plan.map(item => [item.target, item])).values(),
            ];
            await sdk.default.setNotificationCategories([
              ...categories.filter(
                category =>
                  category.id !== reminderCategory &&
                  !category.id.startsWith(`${reminderCategory}.`),
              ),
              ...unique.map(item => ({
                id: `${reminderCategory}.${item.target}`,
                actions: [
                  {
                    id: reminderAction,
                    title: item.actionLabel,
                    foreground: true,
                  },
                ],
              })),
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
                  actionVersion: '2',
                  materialId: item.materialId ?? '',
                  segmentId: item.segmentId ?? '',
                  contentVersion:
                    item.contentVersion === undefined
                      ? ''
                      : String(item.contentVersion),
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
                      title: item.actionLabel,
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
                  categoryId: `${reminderCategory}.${item.target}`,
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
                timestamp: item.at,
                alarmManager: { type: sdk.AlarmType.SET },
              },
            );
          }
        }
        await sdk.default.cancelTriggerNotifications(
          ownedIds.filter(id => !expected.some(item => item.id === id)),
        );
        await reminderStore.write({ ...intent, pendingError: false });
      } catch (cause) {
        // Keep valid same-owner schedules on a failed refresh. A scope replacement must never retain old-owner requests.
        try {
          if (!sameOwner)
            await sdk.default.cancelTriggerNotifications(
              (
                await sdk.default.getTriggerNotificationIds()
              ).filter(isReminderId),
            );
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
      else {
        // Fresh denial has no channel yet. Android cannot open a settings page for a nonexistent channel.
        const settings = await sdk.default.getNotificationSettings();
        const channel =
          settings.authorizationStatus !== sdk.AuthorizationStatus.DENIED &&
          (await sdk.default.isChannelCreated(reminderChannel))
            ? reminderChannel
            : undefined;
        await sdk.default.openNotificationSettings(channel);
      }
    },
  };
}

/** Clears only GStudy study/review notifications and device preferences; does not revoke OS permissions. */
export async function clearDeviceReminders() {
  const sdk = await notificationApi();
  if (sdk) {
    await sdk.default.cancelTriggerNotifications(
      (await sdk.default.getTriggerNotificationIds()).filter(isReminderId),
    );
    const displayed = await sdk.default.getDisplayedNotifications();
    await sdk.default.cancelDisplayedNotifications(
      displayed.map(item => item.id).filter(isReminderId),
    );
  }
  await reminderStore.reset();
}
