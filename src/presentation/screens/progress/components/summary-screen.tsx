import type { ReactNode } from 'react';
import type { AnalyticsSummary } from '@/domain/analytics/analytics';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { View } from 'react-native';
import { useProgressSummary } from '../hook';
import { styles } from '../styles';
import { ProgressPeriodPicker } from './filter-picker';

/** Shares status and scroll layout across the three summary routes. */
export function ProgressSummaryScreen({
  children,
  testID,
}: {
  children: (summary: AnalyticsSummary) => ReactNode;
  testID: string;
}) {
  const { summary, loading, error, retry } = useProgressSummary();

  return (
    <ScreenWrapper scroll safeAreaEdges={[]} testID={testID}>
      <View style={styles.sections}>
        <View style={styles.filters}>
          <ProgressPeriodPicker />
        </View>
        {loading && <Loading variant={summary ? 'inline' : 'skeleton'} />}
        {error && (
          <ErrorState
            titleKey="analytics.summaryError"
            onRetry={retry}
            variant={summary ? 'banner' : 'card'}
          />
        )}
        {summary && children(summary)}
      </View>
    </ScreenWrapper>
  );
}
