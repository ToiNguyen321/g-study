import { useNavigation } from '@react-navigation/native';
import { VocabularyStatistics } from './components/vocabulary-stats';
import { ProgressSummaryScreen } from './components/summary-screen';

export function ProgressVocabularyScreen() {
  const navigation = useNavigation();

  return (
    <ProgressSummaryScreen testID="progress.vocabulary.screen">
      {summary => (
        <VocabularyStatistics
          summary={summary}
          onReview={() => navigation.navigate('Review')}
          onStats={() =>
            navigation.navigate('Review', { initialPanel: 'stats' })
          }
        />
      )}
    </ProgressSummaryScreen>
  );
}
