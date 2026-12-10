import { Platform } from 'react-native';
import { isReminderTarget } from '@/domain/reminders/reminders';
import type { ReminderTap } from '@/domain/reminders/reminders';
import type { Notification } from 'react-native-notify-kit';
import { reminderStore } from '@/infrastructure/reminders/device-store';
import {
  notificationApi,
  isReminderId,
  reminderAction,
  reminderSource,
} from '@/infrastructure/reminders/notification-api';

const listeners = new Set<() => void>();
let started: Promise<void> | null = null;
let pendingFailure: unknown = null;
let previous: { key: string; at: number } | null = null;
let captureTail: Promise<void> = Promise.resolve();
const externalTapListeners = new Set<() => void>();
let externalTap: Notification | null = null;
/** Preserve a latest-wins tap from another source for the future FCM owner.
 * getInitialNotification is one-shot, so its result must not disappear in the local-reminder branch.
 * This is an in-memory inbox only; no remote payload is written into reminder or learning storage.
 */
function receiveTap(
  notification: Notification | undefined,
  actionId?: string,
): Promise<void> {
  if (!notification) return Promise.resolve();
  if (
    isReminderId(notification.id) &&
    notification.data?.source === reminderSource
  )
    return capture(notification, actionId === reminderAction);
  externalTap = notification;
  externalTapListeners.forEach(listener => listener());
  return Promise.resolve();
}
export function takeExternalNotificationTap() {
  const tap = externalTap;
  externalTap = null;
  return tap;
}
export function subscribeExternalNotificationTaps(listener: () => void) {
  externalTapListeners.add(listener);
  return () => {
    externalTapListeners.delete(listener);
  };
}

/** Only local-reminder data is allowlisted here. Future Firebase routing belongs beside this branch, not in reminder business logic. */
function capture(notification: Notification | undefined, openReview = false) {
  if (
    !notification ||
    !isReminderId(notification.id) ||
    notification.data?.source !== reminderSource
  )
    return Promise.resolve();
  const data = notification.data;
  if (
    typeof data.ownerId !== 'string' ||
    typeof data.languageProfileId !== 'string' ||
    typeof data.revision !== 'string' ||
    !/^\d+$/.test(data.revision) ||
    !Number.isSafeInteger(Number(data.revision)) ||
    !isReminderTarget(data.target)
  )
    return Promise.resolve();
  const tap: ReminderTap = {
    ownerId: data.ownerId,
    languageProfileId: data.languageProfileId,
    revision: Number(data.revision),
    openReview: data.actionVersion === '2' ? false : openReview,
    materialId:
      typeof data.materialId === 'string' && data.materialId
        ? data.materialId
        : undefined,
    segmentId:
      typeof data.segmentId === 'string' && data.segmentId
        ? data.segmentId
        : undefined,
    contentVersion:
      typeof data.contentVersion === 'string' &&
      /^\d+$/.test(data.contentVersion) &&
      Number.isSafeInteger(Number(data.contentVersion))
        ? Number(data.contentVersion)
        : undefined,
    target: data.target,
  };
  const key = `${notification.id}:${data.ownerId}:${data.languageProfileId}:${data.revision}:${openReview}`;
  const at = Date.now();
  if (previous?.key === key && at - previous.at < 1500)
    return Promise.resolve();
  previous = { key, at };
  captureTail = captureTail
    .then(async () => {
      await reminderStore.saveTap(tap);
      pendingFailure = null;
      listeners.forEach(listener => listener());
    })
    .catch(cause => {
      pendingFailure = cause;
      listeners.forEach(listener => listener());
    });
  return captureTail;
}
/** Register one SDK background handler for the app. Receiving FCM later must not register a second competing handler.
 * The headless branch records a tap only; it does not schedule, infer due cards, navigate or count learning.
 */
export function registerNotificationEvents() {
  started ??= (async () => {
    const sdk = await notificationApi();
    if (!sdk) {
      started = null;
      return;
    }
    sdk.default.onBackgroundEvent(async event => {
      if (
        event.type === sdk.EventType.PRESS ||
        (event.type === sdk.EventType.ACTION_PRESS &&
          event.detail.pressAction?.id === reminderAction)
      )
        await receiveTap(
          event.detail.notification,
          event.detail.pressAction?.id,
        );
    });
    sdk.default.onForegroundEvent(event => {
      if (
        event.type === sdk.EventType.PRESS ||
        (event.type === sdk.EventType.ACTION_PRESS &&
          event.detail.pressAction?.id === reminderAction)
      )
        receiveTap(event.detail.notification, event.detail.pressAction?.id);
    });
    if (Platform.OS === 'android') {
      const initial = await sdk.default.getInitialNotification();
      if (initial)
        await receiveTap(initial.notification, initial.pressAction?.id);
    }
  })().catch(cause => {
    pendingFailure = cause;
    listeners.forEach(listener => listener());
  });
  return started;
}
export function subscribeReminderTaps(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function notificationEventError() {
  return pendingFailure;
}
