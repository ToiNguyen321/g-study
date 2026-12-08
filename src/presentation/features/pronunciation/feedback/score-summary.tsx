import { View } from 'react-native';

import type { PronunciationDetails } from '@/domain/entities/pronunciation/pronunciation';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Preserve both upstream metrics; visual emphasis is not a new grade or threshold. */
export function PronunciationScoreSummary({
  details,
}: {
  details: PronunciationDetails;
}) {
  return (
    <View style={styles.summary}>
      <View style={styles.overall}>
        <Text t18n="pronunciation.overall" variant="label" tone="onSelected" />
        <Text
          variant="display"
          tone="onSelected"
          testID="pronunciation.overall"
        >{`${Math.round(details.rawScores.overall * 100)}/100`}</Text>
      </View>
      <View style={styles.accuracy}>
        <Text t18n="pronunciation.accuracy" variant="label" tone="secondary" />
        <Text
          variant="screenTitle"
          testID="pronunciation.accuracy"
        >{`${Math.round(details.rawScores.accuracy * 100)}/100`}</Text>
      </View>
    </View>
  );
}
