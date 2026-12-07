import type { SqliteExecutor } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { dayKey, localDayStart, shiftDay } from '@/domain/analytics/analytics';
import type {
  DayActivity,
  StudyActivity,
  StudyPreferences,
} from '@/domain/analytics/analytics';

/** Aggregates source activity before mapping. Home supplies a seven-day lower bound, Progress can request lifetime streak evidence. */
export async function readActivityTimeline(
  tx: SqliteExecutor,
  scope: MaterialScope,
  pref: StudyPreferences,
  end: Date,
  start: Date,
  historyStart: Date,
) {
  const args = [scope.ownerId, scope.languageProfileId];
  // Split at local calendar boundaries in SQLite, aggregate before crossing the repository boundary.
  const { rows: durationDays } = await tx.execute(
    `WITH RECURSIVE parts(activity,begin_ms,end_ms,density) AS (
      SELECT activity,MAX(unixepoch(started_at,'subsec')*1000,?),MIN(unixepoch(ended_at,'subsec')*1000,?),
      active_duration_ms/(unixepoch(ended_at,'subsec')*1000-unixepoch(started_at,'subsec')*1000)
      FROM study_segments WHERE owner_id=? AND language_profile_id=? AND started_at<=? AND ended_at>started_at AND ended_at>?
    ), split(activity,cursor,finish,density,boundary) AS (
      SELECT activity,begin_ms,end_ms,density,MIN(end_ms,unixepoch(datetime(begin_ms/1000,'unixepoch','localtime','start of day','+1 day','utc'))*1000) FROM parts
      UNION ALL SELECT activity,boundary,finish,density,MIN(finish,unixepoch(datetime(boundary/1000,'unixepoch','localtime','start of day','+1 day','utc'))*1000) FROM split WHERE boundary<finish
    ) SELECT strftime('%Y-%m-%d',cursor/1000,'unixepoch','localtime') AS day,activity,ROUND(SUM((boundary-cursor)*density)) AS duration FROM split WHERE boundary>cursor GROUP BY day,activity`,
    [
      historyStart.getTime(),
      end.getTime(),
      ...args,
      end.toISOString(),
      historyStart.toISOString(),
    ],
  );
  const { rows: events } = await tx.execute(
    `SELECT strftime('%Y-%m-%d',at,'localtime') AS day,count(*) AS total FROM (
      SELECT v.created_at AS at FROM vocabulary v WHERE v.owner_id=? AND v.language_profile_id=?
      UNION ALL SELECT l.reviewed_at AS at FROM effective_review_logs l JOIN review_cards c ON c.owner_id=l.owner_id AND c.id=l.card_id JOIN vocabulary v ON v.owner_id=c.owner_id AND v.id=c.vocabulary_id WHERE v.owner_id=? AND v.language_profile_id=?
      UNION ALL SELECT a.updated_at AS at FROM practice_attempts a JOIN practice_sessions s ON s.owner_id=a.owner_id AND s.id=a.session_id WHERE a.owner_id=? AND s.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL
      UNION ALL SELECT e.recorded_at AS at FROM review_study_events e JOIN review_study_sessions s ON s.owner_id=e.owner_id AND s.id=e.session_id WHERE e.owner_id=? AND s.language_profile_id=? AND s.mode='practice' AND NOT EXISTS(SELECT 1 FROM review_study_undo u WHERE u.owner_id=e.owner_id AND u.event_id=e.id)) WHERE at>=? AND at<=? GROUP BY day`,
    [
      ...args,
      ...args,
      ...args,
      ...args,
      historyStart.toISOString(),
      end.toISOString(),
    ],
  );
  const days = new Map<string, DayActivity>();
  const bucket = (date: Date) => {
    const key = dayKey(date);
    let value = days.get(key);
    if (!value) {
      value = {
        day: key,
        durationMs: 0,
        events: 0,
        tracked:
          shiftDay(date, 1).getTime() > Date.parse(pref.trackingStartedAt),
        fullTracking:
          localDayStart(date).getTime() >= Date.parse(pref.trackingStartedAt),
      };
      days.set(key, value);
    }
    return value;
  };
  const durations = new Map<StudyActivity, number>();
  for (const row of durationDays) {
    const [year, month, date] = String(row.day).split('-').map(Number);
    const value = bucket(new Date(year, month - 1, date));
    const duration = Number(row.duration);
    value.durationMs += duration;
    if (String(row.day) >= dayKey(start)) {
      const activity = row.activity as StudyActivity;
      durations.set(activity, (durations.get(activity) ?? 0) + duration);
    }
  }
  for (const event of events) {
    const [year, month, date] = String(event.day).split('-').map(Number);
    bucket(new Date(year, month - 1, date)).events = Number(event.total);
  }

  return { days, bucket, durations };
}
