import { useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { AnalyticsHistoryFilter } from '@/domain/analytics/analytics';
import { useAnalytics } from '@/presentation/features/analytics/use-analytics';
import { StudyHistory } from './components/history-list';
import { useProgressRange } from './range';

type HistoryFilters = {
  day: string | null;
  activity: AnalyticsHistoryFilter | null;
};
export type ProgressTabParams = {
  overview: undefined;
  vocabulary: undefined;
  skills: undefined;
  history: HistoryFilters | undefined;
};

/** Route filters survive opening a result and start a fresh list when the query changes. */
export function ProgressHistoryScreen({
  route,
}: StaticScreenProps<HistoryFilters | undefined>) {
  const repository = useAnalytics();
  const { range } = useProgressRange();
  const navigation =
    useNavigation<BottomTabNavigationProp<ProgressTabParams, 'history'>>();
  const { activity = null, day = null } = route.params ?? {};

  return (
    <StudyHistory
      key={`${range}:${activity ?? ''}:${day ?? ''}`}
      repository={repository}
      range={range}
      activity={activity}
      day={day}
      onClearDay={() => navigation.setParams({ day: null })}
      onActivityChange={value => navigation.setParams({ activity: value })}
      onClear={() => navigation.setParams({ day: null, activity: null })}
    />
  );
}
