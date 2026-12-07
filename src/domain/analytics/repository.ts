import type {
  AnalyticsHistoryItem,
  AnalyticsHomeSummary,
  AnalyticsRange,
  AnalyticsSummary,
  AnalyticsHistoryFilter,
  StudyPreferences,
  StudySegment,
} from './analytics';

/** Profile-scoped analytics boundary. Mutations reject invalid scopes/data, reads reject storage failures.
 * History uses a stable timestamp/ID cursor with pages of at most 30 entries.
 */
export interface AnalyticsRepository {
  preferences(): Promise<StudyPreferences>;
  home(): Promise<AnalyticsHomeSummary>;
  setGoal(minutes: number | null): Promise<void>;
  saveSegment(segment: StudySegment): Promise<void>;
  summary(range: AnalyticsRange): Promise<AnalyticsSummary>;
  history(
    before: { at: string; id: string } | null,
    activity: AnalyticsHistoryFilter | null,
    day: string | null,
    range: AnalyticsRange,
  ): Promise<AnalyticsHistoryItem[]>;
}
