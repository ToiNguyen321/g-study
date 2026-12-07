import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { SkillStatistics } from './components/skill-stats';
import { ProgressSummaryScreen } from './components/summary-screen';
import type { ProgressTabParams } from './history';

export function ProgressSkillsScreen() {
  const navigation = useNavigation();
  const tabs = useNavigation<BottomTabNavigationProp<ProgressTabParams>>();

  return (
    <ProgressSummaryScreen testID="progress.skills.screen">
      {summary => (
        <SkillStatistics
          summary={summary}
          onSkill={activity =>
            tabs.navigate('history', {
              activity:
                activity === 'dictation' ? 'listeningAndDictation' : activity,
              day: null,
            })
          }
          onMistakes={() => navigation.navigate('Mistakes')}
        />
      )}
    </ProgressSummaryScreen>
  );
}
