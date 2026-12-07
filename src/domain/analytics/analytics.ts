import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import type { MaterialScope } from '@/domain/entities/material/material';

export const studyActivities = [
  'reading',
  'listening',
  'speaking',
  'translation',
  'dictation',
  'review',
] as const;
export type StudyActivity = (typeof studyActivities)[number];
export type AnalyticsHistoryFilter = StudyActivity | 'listeningAndDictation';
export type AnalyticsRange = 7 | 30 | 90 | 'all';
export type StudySegment = MaterialScope & {
  id: string;
  activity: StudyActivity;
  materialId: string | null;
  contentVersion?: number | null;
  attemptId?: string | null;
  startedAt: string;
  endedAt: string;
  activeDurationMs: number;
  revision: number;
};
export type StudyPreferences = {
  dailyMinutes: number | null;
  trackingStartedAt: string;
};
export type DayActivity = {
  day: string;
  durationMs: number;
  events: number;
  fullTracking: boolean;
  tracked?: boolean;
};
export type AnalyticsHistoryItem = {
  id: string;
  at: string;
  activity: StudyActivity;
  title: string | null;
  materialId: string | null;
  attemptId: string | null;
  source?: { segmentId: string; contentVersion: number };
  durationMs: number | null;
};
export type SkillScoreSeries = {
  method: string;
  scored: number;
  meanScore: number;
};
export type SkillStatistic = {
  activity: StudyActivity;
  durationMs: number;
  submitted: number;
  scored: number;
  meanScore: number | null;
  metric: string | null;
  series: SkillScoreSeries[];
};
export type AnalyticsHomeSummary = {
  preferences: StudyPreferences;
  week: DayActivity[];
  today: { newWords: number; reviewedCards: number; submitted: number };
};
export type AnalyticsSummary = {
  preferences: StudyPreferences;
  range: AnalyticsRange;
  totalDurationMs: number;
  previousDurationMs: number | null;
  goalDays: number | null;
  fullTrackingDays: number;
  reviewBudgetRemaining: number;
  today: { newWords: number; reviewedCards: number; submitted: number };
  activeDays: number;
  currentStreak: number;
  longestStreak: number;
  newWords: number;
  activeWords: number;
  dueNow: number;
  completedReadings: number;
  uniqueFreeCards: number;
  submitted: number;
  scheduledRatings: number;
  freeRatings: number;
  uniqueScheduledCards: number;
  goodEasyByMode: { scheduled: number; free: number };
  ratings: Record<'again' | 'hard' | 'good' | 'easy', number>;
  vocabularyStatus: Record<
    'new' | 'learning' | 'familiar' | 'mastered',
    number
  >;
  days: DayActivity[];
  heatmap: DayActivity[];
  skills: SkillStatistic[];
  errorGroups: {
    type: AssessmentIssue['type'];
    activity: StudyActivity;
    count: number;
    attempts: number;
    assessed: number;
  }[];
  savedMistakes: { open: number; resolved: number };
};

/** Local calendar arithmetic retains DST boundaries. The end of today's range is the query time. */
export function localDayStart(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(date.getDate()).padStart(2, '0')}`;
}
export function shiftDay(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + amount);
}
/** Counts consecutive observed study days, keeping yesterday's run when today has no learning yet. */
export function studyStreak(days: readonly DayActivity[], now: Date) {
  const active = new Set(
    days.filter(d => d.durationMs >= 60_000 || d.events > 0).map(d => d.day),
  );
  let current = 0;
  let cursor = localDayStart(now);
  if (!active.has(dayKey(cursor))) cursor = shiftDay(cursor, -1);
  while (active.has(dayKey(cursor))) {
    current++;
    cursor = shiftDay(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const day of [...active].sort()) {
    const [y, m, d] = day.split('-').map(Number);
    run =
      previous === dayKey(shiftDay(new Date(y, m - 1, d), -1)) ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = day;
  }
  return { current, longest };
}
export type StudyInsight = {
  key:
    | 'regular'
    | 'due'
    | 'freeDue'
    | 'reinforce'
    | 'insufficient'
    | 'increase'
    | 'decrease'
    | 'repeatedErrors'
    | 'diversify';
  count: number;
  total?: number;
  target: 'review' | 'practice' | 'mistakes';
};
/** At most three offline observations based on real samples. Self-ratings remain distinct from objective scores. */
export function studyInsights(summary: AnalyticsSummary): StudyInsight[] {
  const insights: StudyInsight[] = [];
  if (summary.dueNow > 0)
    insights.push({
      key: summary.reviewBudgetRemaining > 0 ? 'due' : 'freeDue',
      count: summary.dueNow,
      target: 'review',
    });
  const total = Object.values(summary.ratings).reduce((a, b) => a + b, 0);
  if (
    total >= 20 &&
    (summary.ratings.good + summary.ratings.easy) / total < 0.6
  )
    insights.push({
      key: 'reinforce',
      count: summary.ratings.good + summary.ratings.easy,
      total,
      target: 'review',
    });
  if (summary.range === 7 && summary.activeDays >= 5)
    insights.push({
      key: 'regular',
      count: summary.activeDays,
      target: 'practice',
    });
  if (
    summary.previousDurationMs !== null &&
    summary.previousDurationMs >= 30 * 60000
  ) {
    const change =
      (summary.totalDurationMs - summary.previousDurationMs) /
      summary.previousDurationMs;
    if (Math.abs(change) >= 0.15)
      insights.push({
        key: change > 0 ? 'increase' : 'decrease',
        count: Math.round(Math.abs(change) * 100),
        target: 'practice',
      });
  }
  const repeated = summary.errorGroups.find(
    group => group.assessed >= 5 && group.attempts >= 3,
  );
  if (repeated)
    insights.push({
      key: 'repeatedErrors',
      count: repeated.attempts,
      total: repeated.assessed,
      target: 'mistakes',
    });
  if (
    summary.totalDurationMs >= 60 * 60000 &&
    summary.skills.some(skill => skill.durationMs === 0)
  )
    insights.push({
      key: 'diversify',
      count: Math.floor(summary.totalDurationMs / 60000),
      target: 'practice',
    });
  if (!insights.length)
    insights.push({
      key: 'insufficient',
      count: summary.activeDays,
      target: 'practice',
    });
  return insights.slice(0, 3);
}

/** Largest-remainder rounding makes the displayed activity shares add to exactly 100%. */
export function activityShares(skills: readonly SkillStatistic[]) {
  const total = skills.reduce((sum, skill) => sum + skill.durationMs, 0);
  if (total === 0)
    return skills.map(skill => ({
      activity: skill.activity,
      percentage: null,
    }));
  const shares = skills.map(skill => ({
    activity: skill.activity,
    raw: (skill.durationMs / total) * 100,
    percentage: Math.floor((skill.durationMs / total) * 100),
  }));
  const remainder =
    100 - shares.reduce((sum, value) => sum + value.percentage, 0);
  const order = [...shares].sort(
    (a, b) => b.raw - b.percentage - (a.raw - a.percentage),
  );
  for (let index = 0; index < remainder; index++) order[index].percentage++;
  return shares.map(({ activity, percentage }) => ({ activity, percentage }));
}
