import { activityShares, studyActivities, studyInsights } from '../analytics';
import type { AnalyticsSummary } from '../analytics';

const empty: AnalyticsSummary = {
  preferences: { dailyMinutes: 20, trackingStartedAt: '2026-12-01T00:00:00Z' },
  range: 7,
  totalDurationMs: 0,
  previousDurationMs: null,
  goalDays: 0,
  fullTrackingDays: 0,
  reviewBudgetRemaining: 10,
  today: { newWords: 0, reviewedCards: 0, submitted: 0 },
  activeDays: 0,
  currentStreak: 0,
  longestStreak: 0,
  newWords: 0,
  activeWords: 0,
  dueNow: 0,
  completedReadings: 0,
  uniqueFreeCards: 0,
  submitted: 0,
  scheduledRatings: 0,
  freeRatings: 0,
  uniqueScheduledCards: 0,
  goodEasyByMode: { scheduled: 0, free: 0 },
  ratings: { again: 0, hard: 0, good: 0, easy: 0 },
  vocabularyStatus: { new: 0, learning: 0, familiar: 0, mastered: 0 },
  days: [],
  heatmap: [],
  skills: studyActivities.map(activity => ({
    activity,
    durationMs: 0,
    submitted: 0,
    scored: 0,
    meanScore: null,
    metric: null,
    series: [],
  })),
  errorGroups: [],
  savedMistakes: { open: 0, resolved: 0 },
};
test('offline insights require real thresholds and choose free practice after the daily budget is exhausted', () => {
  expect(studyInsights(empty)[0].key).toBe('insufficient');
  expect(
    studyInsights({ ...empty, dueNow: 2, reviewBudgetRemaining: 0 })[0].key,
  ).toBe('freeDue');
  expect(
    studyInsights({
      ...empty,
      ratings: { again: 10, hard: 2, good: 7, easy: 0 },
    }).some(i => i.key === 'reinforce'),
  ).toBe(false);
  expect(
    studyInsights({
      ...empty,
      ratings: { again: 10, hard: 2, good: 8, easy: 0 },
    })[0].key,
  ).toBe('reinforce');
  expect(studyInsights({ ...empty, activeDays: 5 })[0].key).toBe('regular');
  expect(
    studyInsights({
      ...empty,
      totalDurationMs: 3600000,
      previousDurationMs: 1800000,
    })[0].key,
  ).toBe('increase');
  expect(
    studyInsights({
      ...empty,
      totalDurationMs: 3600000,
      previousDurationMs: 0,
    }).some(i => i.key === 'increase'),
  ).toBe(false);
  expect(
    studyInsights({
      ...empty,
      errorGroups: [
        {
          type: 'grammar',
          activity: 'translation',
          count: 3,
          attempts: 3,
          assessed: 5,
        },
      ],
    }).some(i => i.key === 'repeatedErrors'),
  ).toBe(true);
  expect(
    studyInsights({
      ...empty,
      dueNow: 10,
      activeDays: 7,
      totalDurationMs: 3600000,
      ratings: { again: 20, hard: 0, good: 0, easy: 0 },
    }),
  ).toHaveLength(3);
});
test('displayed shares sum to 100 and zero measured time has no invented percentages', () => {
  const skills = empty.skills
    .slice(0, 3)
    .map(skill => ({ ...skill, durationMs: 1 }));
  expect(activityShares(skills).map(share => share.percentage)).toEqual([
    34, 33, 33,
  ]);
  expect(
    activityShares(empty.skills).every(share => share.percentage === null),
  ).toBe(true);
});
