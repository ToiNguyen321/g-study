import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { ProgressOverview } from './components/overview';
import { ProgressSummaryScreen } from './components/summary-screen';
import type { ProgressTabParams } from './history';

/** The overview can open a calendar day or hand off to a learning feature. */
export function ProgressOverviewScreen() {
  const navigation = useNavigation();
  const tabs = useNavigation<BottomTabNavigationProp<ProgressTabParams>>();

  return (
    <ProgressSummaryScreen testID="progress.overview.screen">
      {summary => (
        <ProgressOverview
          summary={summary}
          onAnalyze={() =>
            navigation.navigate('StudyInsights', { range: summary.range })
          }
          onDay={day => tabs.navigate('history', { day, activity: null })}
          onReview={() => navigation.navigate('Review')}
          onPractice={() => navigation.navigate('Tabs', { screen: 'Practice' })}
          onMistakes={() => navigation.navigate('Mistakes')}
        />
      )}
    </ProgressSummaryScreen>
  );
}
