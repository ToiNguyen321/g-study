import { studyActivities } from './analytics';
import type { AnalyticsSummary, StudyActivity } from './analytics';

const minute = 60_000;

function minutes(value: number) {
  return Math.round((value / minute) * 100) / 100;
}

/** A whitelist of numeric aggregates. Never serialize the analytics snapshot itself. */
export function buildStudyReportInput(
  summary: AnalyticsSummary,
  reviewGoal: number,
  responseLocale: 'en' | 'vi',
) {
  const hasTime = summary.fullTrackingDays > 0 || summary.totalDurationMs > 0;
  return {
    schemaVersion: 1 as const,
    periodDays: summary.range === 'all' ? null : summary.range,
    targetLanguage: 'en' as const,
    responseLocale,
    dataQuality: {
      fullTrackingDays: summary.fullTrackingDays,
      comparablePreviousPeriod: summary.previousDurationMs !== null,
    },
    goal: {
      dailyMinutes: summary.preferences.dailyMinutes,
      dailyReviewCards: reviewGoal,
    },
    activity: {
      totalMinutes: hasTime ? minutes(summary.totalDurationMs) : null,
      activeDays: summary.activeDays,
      goalDays: summary.fullTrackingDays ? summary.goalDays : null,
      minutesByType: hasTime
        ? Object.fromEntries(
            summary.skills.map(skill => [
              skill.activity,
              minutes(skill.durationMs),
            ]),
          )
        : null,
    },
    vocabulary: {
      newWords: summary.newWords,
      dueNow: summary.dueNow,
      scheduledRatings: summary.scheduledRatings,
      freeRatings: summary.freeRatings,
      uniqueScheduledCards: summary.uniqueScheduledCards,
      ratingCounts: {
        again: summary.ratings.again,
        hard: summary.ratings.hard,
        good: summary.ratings.good,
        easy: summary.ratings.easy,
      },
    },
    skills: summary.skills
      .filter(skill => skill.submitted > 0)
      .map(skill => ({
        mode: skill.activity,
        submitted: skill.submitted,
        scored: skill.scored,
        metric: skill.metric,
        meanScore:
          skill.meanScore === null
            ? null
            : Math.round(skill.meanScore * 10) / 10,
      })),
    errorGroups: summary.errorGroups.map(group => ({
      mode: group.activity,
      type: group.type,
      distinctAttempts: group.attempts,
      count: group.count,
    })),
    comparison:
      summary.previousDurationMs === null
        ? null
        : { previousMinutes: minutes(summary.previousDurationMs) },
  };
}

export type StudyReportInput = ReturnType<typeof buildStudyReportInput>;

const kinds = ['strength', 'opportunity', 'trend'] as const;
type ObservationKind = (typeof kinds)[number];
export type StudyReport = {
  summary: string;
  observations: { kind: ObservationKind; text: string; metricRefs: string[] }[];
  actions: {
    activityType: StudyActivity;
    minutes: number;
    reason: string;
    metricRefs: string[];
  }[];
  limitations: string[];
};

function object(input: unknown): Record<string, unknown> | undefined {
  return typeof input === 'object' && input !== null && !Array.isArray(input)
    ? (input as Record<string, unknown>)
    : undefined;
}

function text(input: unknown, max: number) {
  if (typeof input !== 'string') return undefined;
  const value = input.trim();
  return value.length > 0 && value.length <= max ? value : undefined;
}

function metricPaths(input: object, prefix = ''): string[] {
  return Object.entries(input).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'number') return [path];
    if (value && typeof value === 'object') return metricPaths(value, path);
    return [];
  });
}

/** Validates model output and keeps only plain text, known activity IDs and present metric references. */
export function parseStudyReport(
  output: unknown,
  input: StudyReportInput,
): StudyReport | null {
  const value = object(output);
  const summary = text(value?.summary, 600);
  if (!value || !summary) return null;
  const { observations, actions, limitations } = value;
  if (
    !Array.isArray(observations) ||
    observations.length > 3 ||
    !Array.isArray(actions) ||
    actions.length > 3 ||
    !Array.isArray(limitations) ||
    limitations.length > 3
  )
    return null;

  const metrics = new Set(
    metricPaths({
      dataQuality: input.dataQuality,
      goal: input.goal,
      activity: input.activity,
      vocabulary: input.vocabulary,
      skills: input.skills,
      errorGroups: input.errorGroups,
      comparison: input.comparison,
    }),
  );
  function validRefs(refs: unknown): refs is string[] {
    return (
      Array.isArray(refs) &&
      refs.length >= 1 &&
      refs.length <= 5 &&
      refs.every(ref => typeof ref === 'string' && metrics.has(ref))
    );
  }

  const parsed: StudyReport = {
    summary,
    observations: [],
    actions: [],
    limitations: [],
  };
  for (const entry of observations) {
    const row = object(entry);
    const kind = kinds.find(item => item === row?.kind);
    const message = text(row?.text, 360);
    if (!row || !kind || !message || !validRefs(row.metricRefs)) return null;
    parsed.observations.push({
      kind,
      text: message,
      metricRefs: row.metricRefs,
    });
  }
  let suggestedMinutes = 0;
  for (const entry of actions) {
    const row = object(entry);
    const activityType = studyActivities.find(
      item => item === row?.activityType,
    );
    const reason = text(row?.reason, 360);
    const duration = row?.minutes;
    if (
      !row ||
      !activityType ||
      !reason ||
      typeof duration !== 'number' ||
      !Number.isInteger(duration) ||
      duration < 1 ||
      duration > 60 ||
      !validRefs(row.metricRefs)
    )
      return null;
    suggestedMinutes += duration;
    parsed.actions.push({
      activityType,
      minutes: duration,
      reason,
      metricRefs: row.metricRefs,
    });
  }
  if (
    input.goal.dailyMinutes !== null &&
    suggestedMinutes > input.goal.dailyMinutes
  )
    return null;
  for (const limitation of limitations) {
    const message = text(limitation, 240);
    if (!message) return null;
    parsed.limitations.push(message);
  }
  return parsed;
}
