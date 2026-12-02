import type { DashboardRepository } from '@/domain/repositories/dashboard-repository';

/** Formats an ISO timestamp into a local calendar day key (YYYY-MM-DD). */
export function localCalendarDay(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function createDashboard(
  repository: DashboardRepository,
  toLocalDayKey: (isoTimestamp: string) => string = localCalendarDay,
) {
  return {
    today: () => repository.today(),
    progress: () => repository.progress(toLocalDayKey),
  };
}
