/** Device-local preferences, independent of OS authorization and excluded from learning backups. */
export type ReminderScope = { ownerId: string; languageProfileId: string };
/** Internal migration fence; no frequency choice is exposed in Settings. */
export type ReminderDailyLimit = 1 | 2 | 3;
export type ReminderTarget =
  | 'today'
  | 'translation'
  | 'speaking'
  | 'listening'
  | 'review';
export type ReminderPreferences = ReminderScope & {
  studyRemindersEnabled: boolean;
  studyReminderStartHour: number;
  studyReminderEndHour: number;
  studyReminderDailyLimit: ReminderDailyLimit;
  revision: number;
  locale: 'vi' | 'en';
};
export type ReminderPermission =
  | 'notDetermined'
  | 'denied'
  | 'granted'
  | 'unsupported';
/** Only IDs/version travel outside the app; learning text never enters notification payloads. */
export type ReminderDestination = {
  target: ReminderTarget;
  materialId?: string;
  segmentId?: string;
  contentVersion?: number;
};
export type ReminderSelection = {
  id: string;
  at: number;
  templateId: string;
  scenario: string;
  target: ReminderTarget;
};
export type ReminderPlan = ReminderDestination &
  ReminderSelection & {
    time: string;
    title: string;
    body: string;
    actionLabel: string;
  };
export type ReminderSnapshot = {
  preferences: ReminderPreferences | null;
  permission: ReminderPermission;
  scheduledIds: string[];
  pendingError: boolean;
  selections?: ReminderSelection[];
  hasAutoRequestedStudyNotificationPermission?: boolean;
};
export type ReminderTap = ReminderScope &
  ReminderDestination & {
    revision: number;
    /** Compatibility with already delivered T29 v1 actions. */
    openReview?: boolean;
  };
export type ReminderCandidate = ReminderDestination & {
  target: Exclude<ReminderTarget, 'today'>;
  completedToday?: boolean;
};
/** Owner-provided committed facts. Null progress never means the learner has not studied. */
export type ReminderContext = ReminderScope & {
  capturedAt: number;
  day: string;
  studiedToday: boolean | null;
  studiedYesterday: boolean;
  studiedMinutes: number;
  goalMinutes: number | null;
  streakDays: number;
  dueCount: number;
  candidates: ReminderCandidate[];
};
/** Adapter owns OS I/O; application service owns decisions and serializes all mutations. */
export interface ReminderAdapter {
  read(): Promise<ReminderSnapshot>;
  requestPermission(
    eligible?: () => boolean,
    automatic?: boolean,
  ): Promise<ReminderPermission>;
  configure(
    preferences: ReminderPreferences,
    plan: ReminderPlan[],
  ): Promise<ReminderSnapshot>;
  takeTap(): Promise<ReminderTap | null>;
  openSettings(): Promise<void>;
}
export const validReminderTime = (value: string) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const isReminderTarget = (value: unknown): value is ReminderTarget =>
  ['today', 'translation', 'speaking', 'listening', 'review'].some(
    t => t === value,
  );
export function validReminderDailyLimit(
  value: unknown,
): value is ReminderDailyLimit {
  return value === 1 || value === 2 || value === 3;
}
/** One source of truth for the displayed cap and scheduler: a short window reduces the daily maximum. */
export function reminderWindowLimit(
  startHour: number,
  endHour: number,
  dailyLimit: ReminderDailyLimit,
): number {
  return Math.min(dailyLimit, Math.floor((endHour - startHour) / 2) + 1);
}
/** Whole local hours only; both endpoints are usable reminder hours, outside the quiet period. */
export const reminderHours = Array.from(
  { length: 15 },
  (_, index) => index + 7,
);
export function validReminderHour(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 7 &&
    value <= 21
  );
}
export function validReminderWindow(start: unknown, end: unknown): boolean {
  return validReminderHour(start) && validReminderHour(end) && start <= end;
}
/** Fresh installs retain enabled intent until the user chooses otherwise, even without permission. */
export function defaultReminders(scope: ReminderScope): ReminderPreferences {
  return {
    ...scope,
    studyRemindersEnabled: true,
    studyReminderStartHour: 8,
    studyReminderEndHour: 21,
    studyReminderDailyLimit: 3,
    revision: 0,
    locale: 'vi',
  };
}
export function sameReminderScope(a: ReminderScope, b: ReminderScope) {
  return a.ownerId === b.ownerId && a.languageProfileId === b.languageProfileId;
}
export function validateReminderPreferences(p: ReminderPreferences) {
  if (
    !validReminderWindow(p.studyReminderStartHour, p.studyReminderEndHour) ||
    !validReminderDailyLimit(p.studyReminderDailyLimit)
  )
    throw new Error('Invalid reminder settings.');
}
/** Authorization alone is not a delivery guarantee. Zero scheduled slots can mean today's goal is done. */
export function reminderActive(
  snapshot: ReminderSnapshot,
  scope: ReminderScope,
) {
  return (
    !!snapshot.preferences &&
    sameReminderScope(snapshot.preferences, scope) &&
    snapshot.preferences.studyRemindersEnabled &&
    snapshot.permission === 'granted' &&
    !snapshot.pendingError
  );
}
