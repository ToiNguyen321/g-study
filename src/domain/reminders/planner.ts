import { dayKey, shiftDay } from '@/domain/analytics/analytics';
import { composeReminderCopy } from './content';
import {
  reminderWindowLimit,
  sameReminderScope,
  validateReminderPreferences,
} from './reminders';
import type {
  ReminderContext,
  ReminderPlan,
  ReminderPreferences,
  ReminderSelection,
} from './reminders';

/** Finite one-shot slots: seven local days (<=21 requests), no repeat carrying today's assertions tomorrow.
 * Window endpoints are inclusive. Passed slots retain the day's budget after reopening.
 */
export function buildReminderPlan(
  p: ReminderPreferences,
  context?: ReminderContext,
  now = new Date(),
  history: readonly ReminderSelection[] = [],
): ReminderPlan[] {
  validateReminderPreferences(p);
  if (
    !p.studyRemindersEnabled ||
    !context ||
    !sameReminderScope(p, context) ||
    !context.candidates.length
  )
    return [];
  const result: ReminderPlan[] = [];
  const start = p.studyReminderStartHour,
    end = p.studyReminderEndHour;
  // A narrow or equal-hour window lowers the number of slots instead of violating the two-hour gap.
  const count = reminderWindowLimit(start, end, p.studyReminderDailyLimit);
  const slots = Array.from(
    { length: count },
    (_, index) =>
      (count === 1
        ? end
        : start + Math.round((index * (end - start)) / (count - 1))) * 60,
  );
  const pastHistory = history.filter(h => h.at <= now.getTime());
  const recentIds = pastHistory.slice(-5).map(h => h.templateId);
  let lastTarget = pastHistory.at(-1)?.target;
  for (let offset = 0; offset < 7; offset++) {
    const date = shiftDay(now, offset);
    const day = dayKey(date);
    const fresh =
      offset === 0 &&
      context.day === day &&
      context.capturedAt <= now.getTime() &&
      now.getTime() - context.capturedAt < 60_000;
    const candidates = context.candidates.filter(
      c => !fresh || !c.completedToday,
    );
    const goalComplete =
      fresh &&
      context.goalMinutes !== null &&
      context.studiedMinutes >= context.goalMinutes;
    const eligible = goalComplete
      ? candidates.filter(c => c.target === 'review' && context.dueCount > 0)
      : candidates;
    if (!eligible.length) continue;
    const passed = history.filter(
      h => dayKey(new Date(h.at)) === day && h.at <= now.getTime(),
    );
    let remaining = p.studyReminderDailyLimit - passed.length;
    for (const slot of slots) {
      if (remaining <= 0) break;
      const at = new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
        Math.floor(slot / 60),
        slot % 60,
      );
      if (
        at.getTime() <= now.getTime() ||
        passed.some(h => Math.abs(at.getTime() - h.at) < 120 * 60_000)
      )
        continue;
      const ordered = [...eligible].sort(
        (a, b) =>
          Number(b.target === 'review' && fresh && context.dueCount > 0) -
            Number(a.target === 'review' && fresh && context.dueCount > 0) ||
          Number(a.target === lastTarget) - Number(b.target === lastTarget) ||
          a.target.localeCompare(b.target),
      );
      const prioritized =
        fresh &&
        context.dueCount > 0 &&
        ordered.some(c => c.target === 'review')
          ? ordered.filter(c => c.target === 'review')
          : ordered;
      const choices = prioritized.map(candidate => ({
        candidate,
        copy: composeReminderCopy(context, candidate, at, fresh, recentIds),
      }));
      const selected =
        choices.find(c => c.copy && !recentIds.includes(c.copy.templateId)) ??
        choices.find(c => c.copy);
      if (!selected?.copy) continue;
      const { candidate, copy } = selected;
      result.push({
        ...candidate,
        ...copy,
        id: `gstudy.reminder.${day}.${slot}`,
        at: at.getTime(),
        time: `${String(Math.floor(slot / 60)).padStart(2, '0')}:${String(
          slot % 60,
        ).padStart(2, '0')}`,
      });
      recentIds.push(copy.templateId);
      if (recentIds.length > 5) recentIds.shift();
      lastTarget = candidate.target;
      remaining--;
    }
  }
  return result;
}
