import { localApp } from './local-app';
import { dayKey, shiftDay } from '@/domain/analytics/analytics';
import type {
  ReminderCandidate,
  ReminderContext,
  ReminderScope,
} from '@/domain/reminders/reminders';
import nativeMedia from '@/specs/NativeGStudyMedia';

/** Read committed T20/T15 facts and F04–F06 capabilities. Never requests mic, downloads or synthesizes audio. */
export async function readReminderContext(
  scope: ReminderScope,
): Promise<ReminderContext> {
  const now = new Date();
  const home = await localApp.analytics(scope).summary(7);
  const today = home.days.find(d => d.day === dayKey(now));
  const yesterday = home.days.find(d => d.day === dayKey(shiftDay(now, -1)));
  const active = (d: typeof today) =>
    !!d && (d.durationMs >= 60000 || d.events > 0);
  const due = await localApp.review(scope).dueQueue({ limit: 1 });
  const sources = await localApp.reminderSources(scope);
  const candidates: ReminderCandidate[] = [];
  const offline = localApp.offlineTts(scope);
  const settings = await offline.settings();
  // Older binaries cannot report mic permission: fail closed until rebuilt, without prompting during reconciliation.
  const mic = await nativeMedia
    ?.microphonePermission?.()
    .catch(() => 'unavailable');
  for (const { source, completed } of sources) {
    const location = {
      materialId: source.materialId,
      segmentId: source.segmentId,
      contentVersion: source.contentVersion,
    };
    if (
      !candidates.some(c => c.target === 'translation' && !c.completedToday)
    ) {
      candidates.push({
        ...location,
        target: 'translation',
        completedToday: completed.includes('translation'),
      });
    }
    if (settings.kind !== 'right' || !settings.value.model) continue;
    if (
      candidates.some(c => c.target === 'listening' && !c.completedToday) &&
      candidates.some(c => c.target === 'speaking' && !c.completedToday)
    )
      break;
    const config = { model: settings.value.model, voice: settings.value.voice };
    const audio = await offline.readSentence(source, config);
    if (audio.kind !== 'right' || !audio.value) continue;
    if (!candidates.some(c => c.target === 'listening' && !c.completedToday))
      candidates.push({
        ...location,
        target: 'listening',
        completedToday: completed.includes('dictation'),
      });
    if (
      mic === 'granted' &&
      !candidates.some(c => c.target === 'speaking' && !c.completedToday)
    )
      candidates.push({
        ...location,
        target: 'speaking',
        completedToday: completed.includes('speaking'),
      });
  }
  if (due.kind === 'right' && due.value.dueTotal > 0)
    candidates.unshift({ target: 'review' });
  return {
    ...scope,
    capturedAt: now.getTime(),
    day: dayKey(now),
    studiedToday: today ? active(today) : null,
    studiedYesterday: active(yesterday),
    studiedMinutes: (today?.durationMs ?? 0) / 60000,
    goalMinutes: home.preferences.dailyMinutes,
    streakDays: home.currentStreak,
    dueCount: due.kind === 'right' ? due.value.dueTotal : 0,
    candidates,
  };
}
