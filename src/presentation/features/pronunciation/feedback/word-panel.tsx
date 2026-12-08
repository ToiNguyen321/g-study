import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { canSavePronunciationEvidence } from '@/domain/use-cases/pronunciation/feedback';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { styles } from './styles';
import { Text } from '@/presentation/components/text';
import type { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';

import { PronunciationGuidance } from './guidance';
import { displayBand, bandLabels } from './labels';

/** Only the selected word's phones are mounted. A probability is not a
 * recognized sound; observed/kind are rendered only from direct engine evidence.
 * Recording clip bounds are unavailable in the existing player contract, so the
 * explicit preview uses the whole recording rather than an approximate JS timer.
 */
export function PronunciationWordPanel({
  assessment,
  wordIndex,
  mistakes,
  disabled,
  playing,
  onPlayRecording,
}: {
  assessment: PronunciationAssessment;
  wordIndex: number;
  mistakes: ReturnType<typeof useAttemptMistakes>;
  disabled: boolean;
  playing: boolean;
  onPlayRecording: () => void;
}) {
  const word = assessment.pronunciationDetails.words[wordIndex];
  if (!word) return null;
  const offset = assessment.pronunciationDetails.words
    .slice(0, wordIndex)
    .reduce((sum, item) => sum + item.phones.length, 0);
  return (
    <View style={styles.wordPanel} testID="pronunciation.wordPanel">
      <Block gap="sm">
        <Text variant="sectionTitle" accessibilityRole="header">
          {word.text}
        </Text>
        <Text testID="pronunciation.expectedIpa">{`/${word.phones
          .map(phone => phone.expected)
          .join('')}/`}</Text>
        <Text
          t18n="pronunciation.phoneHint"
          tone="secondary"
          variant="bodySmall"
        />
        <Button
          t18n={
            playing ? 'recording.stopPlayback' : 'pronunciation.listenRecording'
          }
          onPress={onPlayRecording}
          disabled={disabled}
          variant="outline"
          icon={<Icon name="play" tone="action" />}
          testID="pronunciation.listenRecording"
        />
        {!word.phones.length && <Text t18n="pronunciation.band.unknown" />}
        {word.phones.map((phone, index) => {
          const errorIndex = offset + index;
          const saved = mistakes.isSaved(assessment.id, errorIndex);
          return (
            <View key={index} style={styles.phone}>
              <View style={styles.row}>
                <View style={styles.phoneLabel}>
                  <Text variant="cardTitle">{`/${phone.expected}/`}</Text>
                  <Text
                    variant="caption"
                    tone="secondary"
                    t18n={bandLabels[displayBand(phone.score)]}
                  />
                </View>
                <Text variant="label">
                  {phone.score === null
                    ? '—'
                    : `${Math.round(phone.score)}/100`}
                </Text>
              </View>
              {phone.observed && (
                <Block gap="xs">
                  <Text t18n="pronunciation.observed" variant="label" />
                  <Text>{`/${phone.observed}/`}</Text>
                </Block>
              )}
              {phone.kind !== 'unknown' && (
                <Text
                  variant="bodySmall"
                  t18n={
                    phone.kind === 'omission'
                      ? 'pronunciation.kind.omission'
                      : phone.kind === 'substitution' && phone.observed
                      ? 'pronunciation.kind.substitution'
                      : phone.kind === 'matched'
                      ? 'pronunciation.kind.matched'
                      : 'pronunciation.kind.unknown'
                  }
                />
              )}
              <PronunciationGuidance ipa={phone.expected} hideUnavailable />
              {canSavePronunciationEvidence(phone) && (
                <Button
                  t18n={
                    saved
                      ? 'pronunciation.savedMistake'
                      : 'pronunciation.saveMistake'
                  }
                  onPress={() => {
                    void mistakes.save(assessment.id, errorIndex);
                  }}
                  disabled={saved || mistakes.saving || disabled}
                  loading={mistakes.isSaving(assessment.id, errorIndex)}
                  variant="outline"
                  testID={`pronunciation.save.${errorIndex}`}
                />
              )}
            </View>
          );
        })}
      </Block>
    </View>
  );
}
