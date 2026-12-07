import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { studyActivity } from '@/di/study-activity';
import type {
  AnalyticsRange,
  AnalyticsSummary,
} from '@/domain/analytics/analytics';
import { useAnalytics } from '@/presentation/features/analytics/use-analytics';
import { useProgressRange } from './range';

type SummaryRequest = {
  repository: ReturnType<typeof useAnalytics>;
  range: AnalyticsRange;
  revision: number;
  summary: AnalyticsSummary | null;
  loading: boolean;
  error: boolean;
};

/** A tab can refresh its current snapshot, but it can only show data for its selected period and profile. */
export function useProgressSummary() {
  const repository = useAnalytics();
  const { range } = useProgressRange();
  const [request, setRequest] = useState<SummaryRequest | null>(null);
  const [revision, retry] = useState(0);
  const current =
    request?.repository === repository && request.range === range
      ? request
      : null;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setRequest(previous => ({
        repository,
        range,
        revision,
        summary:
          previous?.repository === repository && previous.range === range
            ? previous.summary
            : null,
        loading: true,
        error: false,
      }));
      // A failed write must not prevent reading statistics that were already saved.
      studyActivity
        .flush()
        .catch(() => undefined)
        .then(() => (active ? repository.summary(range) : undefined))
        .then(summary => {
          if (active && summary) {
            setRequest({
              repository,
              range,
              revision,
              summary,
              loading: false,
              error: false,
            });
          }
        })
        .catch(() => {
          if (active)
            setRequest(previous =>
              previous ? { ...previous, loading: false, error: true } : null,
            );
        });
      return () => {
        active = false;
      };
    }, [repository, range, revision]),
  );

  return {
    summary: current?.summary ?? null,
    loading: current?.revision !== revision || current.loading,
    error: current?.revision === revision && current.error,
    retry: () => retry(value => value + 1),
  };
}
