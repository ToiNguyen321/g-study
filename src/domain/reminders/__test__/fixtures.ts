import { dayKey } from '@/domain/analytics/analytics';
import type { ReminderContext } from '../reminders';
export const scope = { ownerId: 'owner-a', languageProfileId: 'profile-a' };
export const now = new Date(2026, 11, 10, 9, 0);
export function context(patch: Partial<ReminderContext> = {}): ReminderContext {
  return {
    ...scope,
    capturedAt: now.getTime(),
    day: dayKey(now),
    studiedToday: false,
    studiedYesterday: false,
    studiedMinutes: 0,
    goalMinutes: 20,
    streakDays: 0,
    dueCount: 0,
    candidates: [
      {
        target: 'translation',
        materialId: 'material',
        segmentId: 'segment',
        contentVersion: 1,
      },
    ],
    ...patch,
  };
}
