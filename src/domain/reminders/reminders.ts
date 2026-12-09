/** Device-local intent. Never export this state or treat an enabled preference as OS permission. */
export type ReminderPreferences = {
  ownerId: string;
  languageProfileId: string;
  dailyStudyEnabled: boolean;
  dailyStudyLocalTime: string;
  reviewEnabled: boolean;
  reviewLocalTime: string;
  revision: number;
  locale: 'vi' | 'en';
};
export type ReminderScope = Pick<
  ReminderPreferences,
  'ownerId' | 'languageProfileId'
>;
export type ReminderPermission =
  | 'notDetermined'
  | 'denied'
  | 'granted'
  | 'unsupported';
export type ReminderPlan = {
  id: 'gstudy.reminder.study' | 'gstudy.reminder.review';
  time: string;
  target: 'today' | 'review';
  title: string;
  body: string;
};
export type ReminderSnapshot = {
  preferences: ReminderPreferences | null;
  permission: ReminderPermission;
  scheduledIds: string[];
  pendingError: boolean;
};
export type ReminderTap = ReminderScope & {
  /** Explicit action retains the schedule target for validation before opening Review. */
  openReview?: boolean;
  revision: number;
  target: 'today' | 'review';
};
export interface ReminderAdapter {
  read(): Promise<ReminderSnapshot>;
  requestPermission(): Promise<ReminderPermission>;
  configure(
    preferences: ReminderPreferences,
    plan: ReminderPlan[],
  ): Promise<ReminderSnapshot>;
  takeTap(): Promise<ReminderTap | null>;
  openSettings(): Promise<void>;
}
export const validReminderTime = (value: string) =>
  /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export function defaultReminders(scope: ReminderScope): ReminderPreferences {
  return {
    ...scope,
    dailyStudyEnabled: false,
    dailyStudyLocalTime: '20:00',
    reviewEnabled: false,
    reviewLocalTime: '19:30',
    revision: 0,
    locale: 'vi',
  };
}
export function sameReminderScope(a: ReminderScope, b: ReminderScope) {
  return a.ownerId === b.ownerId && a.languageProfileId === b.languageProfileId;
}
/** At most two recurring wall-clock slots. Equal times merge; generic copy never contains due counts or learning text. */
export function buildReminderPlan(p: ReminderPreferences): ReminderPlan[] {
  if (
    !validReminderTime(p.dailyStudyLocalTime) ||
    !validReminderTime(p.reviewLocalTime)
  )
    throw new Error('Invalid reminder time.');
  const vi = p.locale === 'vi';
  const merged =
    p.dailyStudyEnabled &&
    p.reviewEnabled &&
    p.dailyStudyLocalTime === p.reviewLocalTime;
  const result: ReminderPlan[] = [];
  if (p.dailyStudyEnabled)
    result.push({
      id: 'gstudy.reminder.study',
      time: p.dailyStudyLocalTime,
      target: 'today',
      title: 'GStudy English',
      body: merged
        ? vi
          ? 'Đến giờ học và ôn từ vựng.'
          : 'Time to study and review vocabulary.'
        : vi
        ? 'Đến giờ học cùng GStudy English.'
        : 'Time to study with GStudy English.',
    });
  if (p.reviewEnabled && !merged)
    result.push({
      id: 'gstudy.reminder.review',
      time: p.reviewLocalTime,
      target: 'review',
      title: 'GStudy English',
      body: vi ? 'Đến giờ ôn từ vựng.' : 'Time to review vocabulary.',
    });
  return result;
}
export function reminderActive(
  snapshot: ReminderSnapshot,
  scope: ReminderScope,
) {
  const p = snapshot.preferences;
  if (
    !p ||
    !sameReminderScope(p, scope) ||
    snapshot.permission !== 'granted' ||
    snapshot.pendingError
  )
    return false;
  const plan = buildReminderPlan(p);
  return (
    plan.length > 0 &&
    snapshot.scheduledIds.length === plan.length &&
    plan.every(item => snapshot.scheduledIds.includes(item.id))
  );
}
