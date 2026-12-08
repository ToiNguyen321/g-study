import { View } from 'react-native';
import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import type { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';

import { PronunciationScoreSummary } from './score-summary';
import { PronunciationResultDetails } from './result-details';
import { styles } from './styles';

import { PronunciationWordChips } from './word-chips';
import { PronunciationWordPanel } from './word-panel';

/** A saved result is rendered against its own immutable reference, even when
 * the source material/active model has changed. No engine call occurs on mount.
 */
export function PronunciationFeedback({
  assessment,
  referenceText,
  selected,
  onSelect,
  mistakes,
  disabled,
  playing,
  onPlayRecording,
}: {
  assessment: PronunciationAssessment;
  referenceText: string;
  selected: number | null;
  onSelect: (index: number) => void;
  mistakes: ReturnType<typeof useAttemptMistakes>;
  disabled: boolean;
  playing: boolean;
  onPlayRecording: () => void;
}) {
  const details = assessment.pronunciationDetails;
  return (
    <Card testID="pronunciation.assessment">
      <Block gap="md">
        <View style={styles.row}>
          <View style={styles.badge}>
            <Text
              t18n="pronunciation.offlineBadge"
              variant="caption"
              tone="onSelected"
            />
          </View>
          <Text variant="caption" tone="secondary">
            {new Date(assessment.createdAt).toLocaleString('vi-VN')}
          </Text>
        </View>
        <PronunciationScoreSummary details={details} />
        <Text
          t18n="pronunciation.scoreNotice"
          variant="caption"
          tone="secondary"
        />
        <Block gap="xs">
          <Text t18n="pronunciation.wordsTitle" variant="cardTitle" />
          <Text
            t18n="pronunciation.wordsHint"
            variant="bodySmall"
            tone="secondary"
          />
        </Block>
        <PronunciationWordChips
          details={details}
          referenceText={referenceText}
          selected={selected}
          onSelect={onSelect}
        />
        {selected !== null && (
          <PronunciationWordPanel
            assessment={assessment}
            wordIndex={selected}
            mistakes={mistakes}
            disabled={disabled}
            playing={playing}
            onPlayRecording={onPlayRecording}
          />
        )}
        <PronunciationResultDetails assessment={assessment} />
      </Block>
    </Card>
  );
}
