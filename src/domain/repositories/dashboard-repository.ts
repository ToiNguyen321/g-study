import type {
  DashboardResult,
  ProgressSummary,
  TodaySummary,
} from '@/domain/entities/dashboard/dashboard';

export interface DashboardRepository {
  today(): Promise<DashboardResult<TodaySummary>>;
  progress(
    toLocalDayKey: (isoTimestamp: string) => string,
  ): Promise<DashboardResult<ProgressSummary>>;
}
