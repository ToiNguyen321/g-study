import { notifyStudyProgress } from '@/domain/analytics/progress-events';
import { readActivityTimeline } from './read-activity-timeline';
import { readTodayActivity } from './read-today-activity';
import type { AnalyticsRepository } from '@/domain/analytics/repository';
import { assessmentErrorTypes } from '@/domain/entities/ai/ai';
import type {
  SqliteParameter,
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import {
  dayKey,
  localDayStart,
  shiftDay,
  studyActivities,
  studyStreak,
} from '@/domain/analytics/analytics';
import type {
  AnalyticsRange,
  AnalyticsSummary,
  StudySegment,
  StudyPreferences,
  AnalyticsHistoryItem,
  AnalyticsHistoryFilter,
  AnalyticsHomeSummary,
  StudyActivity,
} from '@/domain/analytics/analytics';

/** Scoped local analytics reads share a single transaction snapshot. No source text/audio is loaded for statistics. */
export function createSqliteAnalyticsRepository(
  db: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date = () => new Date(),
): AnalyticsRepository {
  const args = [scope.ownerId, scope.languageProfileId];
  async function preferences(
    startedAt = now().toISOString(),
  ): Promise<StudyPreferences> {
    await db.execute(
      `INSERT OR IGNORE INTO study_preferences(owner_id,language_profile_id,daily_minutes,tracking_started_at) SELECT ?,?,20,? WHERE EXISTS(SELECT 1 FROM language_profiles WHERE owner_id=? AND id=? AND deleted_at IS NULL)`,
      [...args, new Date(startedAt).toISOString(), ...args],
    );
    return readPreferences(db);
  }
  async function readPreferences(
    executor: SqliteExecutor,
  ): Promise<StudyPreferences> {
    const {
      rows: [row],
    } = await executor.execute(
      'SELECT * FROM study_preferences WHERE owner_id=? AND language_profile_id=?',
      args,
    );
    if (!row) throw new Error('Study profile is unavailable.');
    return {
      dailyMinutes:
        row.daily_minutes === null ? null : Number(row.daily_minutes),
      trackingStartedAt: String(row.tracking_started_at),
    };
  }
  return {
    preferences,
    async setGoal(minutes: number | null) {
      if (
        minutes !== null &&
        (!Number.isInteger(minutes) || minutes < 5 || minutes > 180)
      )
        throw new Error('Invalid study goal.');
      await preferences();
      await db.execute(
        'UPDATE study_preferences SET daily_minutes=? WHERE owner_id=? AND language_profile_id=?',
        [minutes, ...args],
      );
      notifyStudyProgress(scope);
    },
    async saveSegment(segment: StudySegment) {
      if (
        segment.ownerId !== scope.ownerId ||
        segment.languageProfileId !== scope.languageProfileId ||
        !Number.isSafeInteger(segment.activeDurationMs) ||
        segment.activeDurationMs <= 0 ||
        (segment.attemptId != null &&
          (!segment.attemptId ||
            (segment.activity !== 'translation' &&
              segment.activity !== 'dictation'))) ||
        !segment.id ||
        !Number.isSafeInteger(segment.revision) ||
        segment.revision < 1 ||
        !Number.isFinite(Date.parse(segment.startedAt)) ||
        !Number.isFinite(Date.parse(segment.endedAt)) ||
        segment.activeDurationMs >
          Date.parse(segment.endedAt) - Date.parse(segment.startedAt) ||
        !studyActivities.includes(segment.activity) ||
        Date.parse(segment.endedAt) > now().getTime() + 2000 ||
        Date.parse(segment.startedAt) > Date.parse(segment.endedAt)
      )
        throw new Error('Invalid study segment.');
      await preferences(segment.startedAt);
      await db.execute(
        `INSERT INTO study_segments(id,owner_id,language_profile_id,activity,material_id,content_version,started_at,ended_at,active_duration_ms,revision,created_at,updated_at,last_checkpoint_at,attempt_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET ended_at=excluded.ended_at, active_duration_ms=excluded.active_duration_ms,revision=excluded.revision,updated_at=excluded.updated_at,last_checkpoint_at=excluded.last_checkpoint_at WHERE study_segments.owner_id=excluded.owner_id AND study_segments.language_profile_id=excluded.language_profile_id AND study_segments.started_at=excluded.started_at AND study_segments.attempt_id IS excluded.attempt_id AND study_segments.revision<excluded.revision AND study_segments.active_duration_ms<=excluded.active_duration_ms`,
        [
          segment.id,
          ...args,
          segment.activity,
          segment.materialId,
          segment.contentVersion ?? null,
          new Date(segment.startedAt).toISOString(),
          new Date(segment.endedAt).toISOString(),
          segment.activeDurationMs,
          segment.revision,
          new Date(segment.startedAt).toISOString(),
          new Date(segment.endedAt).toISOString(),
          new Date(segment.endedAt).toISOString(),
          segment.attemptId ?? null,
        ],
      );
      notifyStudyProgress(scope);
    },
    async home(): Promise<AnalyticsHomeSummary> {
      await preferences();
      const end = now();
      const start = shiftDay(localDayStart(end), -6);
      let result: AnalyticsHomeSummary | undefined;
      await db.transaction(async tx => {
        const pref = await readPreferences(tx);
        const { bucket } = await readActivityTimeline(
          tx,
          scope,
          pref,
          end,
          start,
          start,
        );
        const week = Array.from({ length: 7 }, (_, index) =>
          bucket(shiftDay(start, index)),
        );
        const today = await readTodayActivity(tx, scope, end);
        result = {
          preferences: pref,
          week,
          today: {
            newWords: today.newWords,
            reviewedCards: today.reviewedCards,
            submitted: today.submitted,
          },
        };
      });
      if (!result) throw new Error('Analytics snapshot is unavailable.');
      return result;
    },
    async summary(range: AnalyticsRange): Promise<AnalyticsSummary> {
      await preferences();
      const end = now();
      const start =
        range === 'all' ? new Date(0) : shiftDay(localDayStart(end), 1 - range);
      let summary: AnalyticsSummary | undefined;
      await db.transaction(async tx => {
        const pref = await readPreferences(tx);
        const { days, bucket, durations } = await readActivityTimeline(
          tx,
          scope,
          pref,
          end,
          start,
          new Date(0),
        );
        const visibleStart =
          range === 'all'
            ? localDayStart(new Date(pref.trackingStartedAt))
            : start;
        for (
          let cursor = visibleStart;
          cursor <= localDayStart(end);
          cursor = shiftDay(cursor, 1)
        )
          bucket(cursor);
        const selected = [...days.values()]
          .filter(d => d.day >= dayKey(start))
          .sort((a, b) => a.day.localeCompare(b.day));
        const {
          rows: [vocab],
        } = await tx.execute(
          `SELECT count(*) AS active FROM vocabulary WHERE owner_id=? AND language_profile_id=? AND archived=0 AND deleted_at IS NULL`,
          args,
        );
        const { rows: statusRows } = await tx.execute(
          `SELECT status,count(*) AS total FROM vocabulary WHERE owner_id=? AND language_profile_id=? AND archived=0 AND deleted_at IS NULL GROUP BY status`,
          args,
        );
        const {
          rows: [newWords],
        } = await tx.execute(
          'SELECT count(*) AS total FROM vocabulary WHERE owner_id=? AND language_profile_id=? AND created_at>=? AND created_at<=?',
          [...args, start.toISOString(), end.toISOString()],
        );
        const {
          rows: [due],
        } = await tx.execute(
          'SELECT count(*) AS total FROM active_review_cards WHERE owner_id=? AND language_profile_id=? AND due_at<=?',
          [...args, end.toISOString()],
        );
        const { rows: ratings } = await tx.execute(
          `SELECT e.rating,s.mode,count(*) AS total,count(DISTINCT i.card_id) AS cards FROM review_study_events e JOIN review_study_sessions s ON s.owner_id=e.owner_id AND s.id=e.session_id JOIN review_study_items i ON i.owner_id=e.owner_id AND i.id=e.item_id WHERE e.owner_id=? AND s.language_profile_id=? AND e.recorded_at>=? AND e.recorded_at<=? AND NOT EXISTS(SELECT 1 FROM review_study_undo u WHERE u.owner_id=e.owner_id AND u.event_id=e.id) GROUP BY e.rating,s.mode`,
          [...args, start.toISOString(), end.toISOString()],
        );
        const { rows: legacy } = await tx.execute(
          `SELECT l.rating,count(*) AS total,count(DISTINCT l.card_id) AS cards FROM effective_review_logs l JOIN review_cards c ON c.owner_id=l.owner_id AND c.id=l.card_id JOIN vocabulary v ON v.owner_id=c.owner_id AND v.id=c.vocabulary_id WHERE l.owner_id=? AND v.language_profile_id=? AND l.reviewed_at>=? AND l.reviewed_at<=? AND NOT EXISTS(SELECT 1 FROM review_study_events e WHERE e.owner_id=l.owner_id AND e.log_id=l.id) GROUP BY l.rating`,
          [...args, start.toISOString(), end.toISOString()],
        );
        const { rows: attempts } = await tx.execute(
          `SELECT a.type,count(*) AS total FROM practice_attempts a JOIN practice_sessions s ON s.owner_id=a.owner_id AND s.id=a.session_id WHERE a.owner_id=? AND s.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=? GROUP BY a.type`,
          [...args, start.toISOString(), end.toISOString()],
        );
        const streak = studyStreak([...days.values()], end);
        const heatmap = Array.from({ length: 84 }, (_, i) =>
          bucket(shiftDay(end, i - 83)),
        );
        const result: AnalyticsSummary = {
          preferences: pref,
          range,
          previousDurationMs: null,
          goalDays: pref.dailyMinutes === null ? null : 0,
          fullTrackingDays: 0,
          reviewBudgetRemaining: 0,
          today: { newWords: 0, reviewedCards: 0, submitted: 0 },
          totalDurationMs: [...durations.values()].reduce((a, b) => a + b, 0),
          activeDays: selected.filter(
            d => d.durationMs >= 60000 || d.events > 0,
          ).length,
          currentStreak: streak.current,
          longestStreak: streak.longest,
          newWords: Number(newWords.total),
          activeWords: Number(vocab.active),
          dueNow: Number(due.total),
          completedReadings: 0,
          uniqueFreeCards: 0,
          submitted: attempts.reduce((sum, r) => sum + Number(r.total), 0),
          scheduledRatings: legacy.reduce(
            (sum, row) => sum + Number(row.total),
            0,
          ),
          freeRatings: 0,
          uniqueScheduledCards: 0,
          goodEasyByMode: { scheduled: 0, free: 0 },
          ratings: { again: 0, hard: 0, good: 0, easy: 0 },
          vocabularyStatus: { new: 0, learning: 0, familiar: 0, mastered: 0 },
          days: selected,
          heatmap,
          skills: studyActivities.map(activity => ({
            activity,
            durationMs: durations.get(activity) ?? 0,
            submitted: Number(
              attempts.find(r => r.type === activity)?.total ?? 0,
            ),
            scored: 0,
            meanScore: null,
            metric: null,
            series: [],
          })),
          errorGroups: [],
          savedMistakes: { open: 0, resolved: 0 },
        };
        for (const row of [...legacy, ...ratings]) {
          const total = Number(row.total);
          const rating = row.rating as keyof typeof result.ratings;
          const free = row.mode === 'practice';
          result.ratings[rating] += total;
          if (row.mode !== undefined) {
            if (free) result.freeRatings += total;
            else result.scheduledRatings += total;
          }
          if (rating === 'good' || rating === 'easy') {
            result.goodEasyByMode[free ? 'free' : 'scheduled'] += total;
          }
        }
        for (const row of statusRows)
          result.vocabularyStatus[
            row.status as keyof typeof result.vocabularyStatus
          ] = Number(row.total);
        const {
          rows: [unique],
        } = await tx.execute(
          `SELECT count(DISTINCT l.card_id) AS total FROM effective_review_logs l JOIN review_cards c ON c.owner_id=l.owner_id AND c.id=l.card_id JOIN vocabulary v ON v.owner_id=c.owner_id AND v.id=c.vocabulary_id WHERE l.owner_id=? AND v.language_profile_id=? AND l.reviewed_at>=? AND l.reviewed_at<=?`,
          [...args, start.toISOString(), end.toISOString()],
        );
        result.uniqueScheduledCards = Number(unique.total);
        // Speaking methods/calibrations keep separate latest results. No details JSON
        // or recording data is scanned to build the aggregate read model.
        const latestScore = `NOT EXISTS(SELECT 1 FROM assessments newer WHERE newer.owner_id=s.owner_id AND newer.attempt_id=s.attempt_id AND (a.type<>'speaking' OR (newer.provider=s.provider AND newer.model=s.model AND newer.prompt_version=s.prompt_version AND newer.schema_version=s.schema_version)) AND (newer.created_at>s.created_at OR(newer.created_at=s.created_at AND newer.id>s.id)))`;
        const { rows: scoreRows } = await tx.execute(
          `SELECT a.type,a.source_language,s.provider,s.model,s.prompt_version,s.schema_version,count(*) AS assessed,count(s.score) AS scored,avg(s.score) AS mean_score FROM practice_attempts a JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id JOIN assessments s ON s.owner_id=a.owner_id AND s.attempt_id=a.id WHERE a.owner_id=? AND p.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=? AND ${latestScore} GROUP BY a.type,a.source_language,s.provider,s.model,s.prompt_version,s.schema_version`,
          [...args, start.toISOString(), end.toISOString()],
        );
        for (const row of scoreRows) {
          const skill = result.skills.find(item => item.activity === row.type);
          if (!skill || !Number(row.scored)) continue;
          const method = `${row.provider}/${row.model}/${row.prompt_version}/v${
            row.schema_version
          }${row.type === 'speaking' ? `/${row.source_language}` : ''}`;
          skill.scored += Number(row.scored);
          skill.series.push({
            method,
            scored: Number(row.scored),
            meanScore: Number(row.mean_score),
          });
        }
        const {
          rows: [speakingScored],
        } = await tx.execute(
          `SELECT count(DISTINCT a.id) AS total FROM practice_attempts a JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id JOIN assessments s ON s.owner_id=a.owner_id AND s.attempt_id=a.id WHERE a.owner_id=? AND p.language_profile_id=? AND a.type='speaking' AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=? AND s.score IS NOT NULL AND ${latestScore}`,
          [...args, start.toISOString(), end.toISOString()],
        );
        const speakingSkill = result.skills.find(
          skill => skill.activity === 'speaking',
        );
        if (speakingSkill) speakingSkill.scored = Number(speakingScored.total);
        for (const skill of result.skills)
          if (skill.series.length === 1) {
            skill.meanScore = skill.series[0].meanScore;
            skill.metric =
              skill.activity === 'dictation'
                ? 'textMatch'
                : skill.series[0].method.startsWith('pronunciada/')
                ? 'offlinePronunciation'
                : 'aiEstimate';
          }
        const { rows: errorRows } = await tx.execute(
          `SELECT a.type AS activity,json_extract(j.value,'$.type') AS type,count(*) AS total,count(DISTINCT a.id) AS attempts FROM practice_attempts a JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id JOIN assessments s ON s.owner_id=a.owner_id AND s.attempt_id=a.id JOIN json_each(s.errors) j WHERE a.owner_id=? AND p.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=? AND s.provider NOT IN ('local','pronunciada') AND NOT EXISTS(SELECT 1 FROM assessments newer WHERE newer.provider<>'pronunciada' AND newer.owner_id=s.owner_id AND newer.attempt_id=s.attempt_id AND (newer.created_at>s.created_at OR(newer.created_at=s.created_at AND newer.id>s.id))) GROUP BY a.type,json_extract(j.value,'$.type')`,
          [...args, start.toISOString(), end.toISOString()],
        );
        const { rows: legacyAssessed } = await tx.execute(
          `SELECT a.type,count(DISTINCT a.id) AS total FROM practice_attempts a JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id JOIN assessments s ON s.owner_id=a.owner_id AND s.attempt_id=a.id WHERE a.owner_id=? AND p.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL AND a.updated_at>=? AND a.updated_at<=? AND s.provider NOT IN ('local','pronunciada') AND NOT EXISTS(SELECT 1 FROM assessments newer WHERE newer.provider<>'pronunciada' AND newer.owner_id=s.owner_id AND newer.attempt_id=s.attempt_id AND (newer.created_at>s.created_at OR(newer.created_at=s.created_at AND newer.id>s.id))) GROUP BY a.type`,
          [...args, start.toISOString(), end.toISOString()],
        );
        result.errorGroups = errorRows.flatMap(row => {
          const type = assessmentErrorTypes.find(value => value === row.type);
          if (!type) return [];
          return [
            {
              type,
              activity: row.activity as StudyActivity,
              count: Number(row.total),
              attempts: Number(row.attempts),
              assessed: Number(
                legacyAssessed.find(value => value.type === row.activity)
                  ?.total ?? 0,
              ),
            },
          ];
        });
        const { rows: mistakes } = await tx.execute(
          `SELECT m.status,count(*) AS total FROM mistakes m JOIN practice_attempts a ON a.owner_id=m.owner_id AND a.id=m.attempt_id JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id WHERE m.owner_id=? AND p.language_profile_id=? AND m.deleted_at IS NULL AND m.created_at>=? AND m.created_at<=? GROUP BY m.status`,
          [...args, start.toISOString(), end.toISOString()],
        );
        for (const row of mistakes)
          if (row.status === 'open' || row.status === 'resolved')
            result.savedMistakes[row.status] = Number(row.total);
        const today = await readTodayActivity(tx, scope, end);
        result.today = {
          newWords: today.newWords,
          reviewedCards: today.reviewedCards,
          submitted: today.submitted,
        };
        result.reviewBudgetRemaining = today.budgetRemaining;

        const trackingStart = new Date(pref.trackingStartedAt);
        const firstFullDay =
          trackingStart.getTime() === localDayStart(trackingStart).getTime()
            ? localDayStart(trackingStart)
            : shiftDay(trackingStart, 1);
        for (
          let cursor = localDayStart(
            new Date(Math.max(start.getTime(), firstFullDay.getTime())),
          );
          cursor <= localDayStart(end);
          cursor = shiftDay(cursor, 1)
        ) {
          result.fullTrackingDays++;
          if (
            pref.dailyMinutes !== null &&
            (days.get(dayKey(cursor))?.durationMs ?? 0) >=
              pref.dailyMinutes * 60000
          )
            result.goalDays!++;
        }
        if (range !== 'all') {
          const previousStart = shiftDay(start, -range);
          const previousEnd = new Date(end);
          previousEnd.setDate(previousEnd.getDate() - range);
          if (Date.parse(pref.trackingStartedAt) <= previousStart.getTime()) {
            const {
              rows: [comparison],
            } = await tx.execute(
              `SELECT COALESCE(SUM(active_duration_ms*MAX(0,MIN(unixepoch(ended_at,'subsec')*1000,?)-MAX(unixepoch(started_at,'subsec')*1000,?))/(unixepoch(ended_at,'subsec')*1000-unixepoch(started_at,'subsec')*1000)),0) AS duration FROM study_segments WHERE owner_id=? AND language_profile_id=? AND started_at<? AND ended_at>?`,
              [
                previousEnd.getTime(),
                previousStart.getTime(),
                ...args,
                previousEnd.toISOString(),
                previousStart.toISOString(),
              ],
            );
            result.previousDurationMs = Math.round(Number(comparison.duration));
          }
        }
        const {
          rows: [completed],
        } = await tx.execute(
          'SELECT count(*) AS total FROM catalog_material_links WHERE owner_id=? AND language_profile_id=? AND completed_at>=? AND completed_at<=?',
          [...args, start.toISOString(), end.toISOString()],
        );
        result.completedReadings = Number(completed.total);
        const {
          rows: [freeCards],
        } = await tx.execute(
          `SELECT count(DISTINCT i.card_id) AS total FROM review_study_events e JOIN review_study_sessions s ON s.owner_id=e.owner_id AND s.id=e.session_id JOIN review_study_items i ON i.owner_id=e.owner_id AND i.id=e.item_id WHERE e.owner_id=? AND s.language_profile_id=? AND s.mode='practice' AND e.recorded_at>=? AND e.recorded_at<=? AND NOT EXISTS(SELECT 1 FROM review_study_undo u WHERE u.owner_id=e.owner_id AND u.event_id=e.id)`,
          [...args, start.toISOString(), end.toISOString()],
        );
        result.uniqueFreeCards = Number(freeCards.total);
        summary = result;
      });
      if (!summary) throw new Error('Analytics snapshot is unavailable.');
      return summary;
    },
    async history(
      before: { at: string; id: string } | null,
      activity: AnalyticsHistoryFilter | null,
      day: string | null,
      range: AnalyticsRange,
    ): Promise<AnalyticsHistoryItem[]> {
      const end = now();
      const [year, month, date] = day?.split('-').map(Number) ?? [];
      const selectedDay = day ? new Date(year, month - 1, date) : null;
      if (
        selectedDay &&
        (!Number.isFinite(selectedDay.getTime()) || dayKey(selectedDay) !== day)
      ) {
        return [];
      }

      const from =
        selectedDay ??
        (range === 'all' ? new Date(0) : shiftDay(end, 1 - range));
      const filters = ['h.at >= ?', 'h.at <= ?'];
      const params: SqliteParameter[] = [
        ...args,
        ...args,
        from.toISOString(),
        end.toISOString(),
      ];
      if (selectedDay) {
        filters.push('h.at < ?');
        params.push(shiftDay(selectedDay, 1).toISOString());
      }
      if (activity === 'listeningAndDictation') {
        filters.push("h.activity IN ('listening', 'dictation')");
      } else if (activity) {
        filters.push('h.activity = ?');
        params.push(activity);
      }
      if (before) {
        filters.push('(h.at, h.id) < (?, ?)');
        params.push(before.at, before.id);
      }

      // Apply active filters with typed parameters. Resolve titles and Reader links
      // for the bounded page once, with explicit column names across both sources.
      const { rows } = await db.execute(
        `WITH history(id, at, activity, material_id, attempt_id, duration, content_version) AS (
          SELECT a.id, a.updated_at, a.type, a.material_id, a.id, NULL, NULL
          FROM practice_attempts a
          JOIN practice_sessions p ON p.owner_id=a.owner_id AND p.id=a.session_id
          WHERE a.owner_id=? AND p.language_profile_id=? AND a.status='submitted' AND a.deleted_at IS NULL
          UNION ALL
          SELECT s.id, s.ended_at, s.activity, s.material_id, NULL, s.active_duration_ms, s.content_version
          FROM study_segments s
          WHERE s.owner_id=? AND s.language_profile_id=? AND NOT EXISTS (
            SELECT 1 FROM practice_attempts a
            WHERE a.owner_id=s.owner_id AND a.id=s.attempt_id
              AND a.type=s.activity AND a.material_id=s.material_id
              AND a.status='submitted' AND a.deleted_at IS NULL
          )
        ), page AS (
          SELECT h.id, h.at, h.activity, h.material_id, h.attempt_id, h.duration, h.content_version
          FROM history h WHERE ${filters.join(' AND ')}
          ORDER BY h.at DESC, h.id DESC LIMIT 30
        )
        SELECT h.id, h.at, h.activity, m.title, h.material_id, h.attempt_id,
          CASE WHEN h.attempt_id IS NULL THEN h.duration ELSE (
            SELECT SUM(s.active_duration_ms) FROM study_segments s
            WHERE s.owner_id=? AND s.language_profile_id=? AND s.attempt_id=h.attempt_id
              AND s.activity=h.activity AND s.material_id=h.material_id
          ) END AS duration,
          CASE WHEN h.activity='reading' AND m.content_version=h.content_version
            AND m.archived=0 AND m.deleted_at IS NULL THEN h.content_version END AS read_version,
          CASE WHEN h.activity='reading' THEN (
            SELECT seg.id FROM segments seg
            WHERE seg.owner_id=m.owner_id AND seg.material_id=h.material_id
              AND seg.content_version=h.content_version AND seg.deleted_at IS NULL
            ORDER BY seg.order_index LIMIT 1
          ) END AS read_segment
        FROM page h
        LEFT JOIN materials m ON m.owner_id=? AND m.id=h.material_id
        ORDER BY h.at DESC, h.id DESC`,
        [...params, ...args, scope.ownerId],
      );
      return rows.map(r => ({
        id: String(r.id),
        at: String(r.at),
        activity: r.activity as StudyActivity,
        title: r.title == null ? null : String(r.title),
        materialId: r.material_id == null ? null : String(r.material_id),
        attemptId: r.attempt_id == null ? null : String(r.attempt_id),
        durationMs: r.duration == null ? null : Number(r.duration),
        source:
          typeof r.read_version === 'number' &&
          typeof r.read_segment === 'string'
            ? { contentVersion: r.read_version, segmentId: r.read_segment }
            : undefined,
      }));
    },
  };
}
