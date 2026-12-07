import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { pronunciationCoverage } from '@/domain/use-cases/pronunciation/feedback';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import type { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';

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
  const details = assessment.pronunciationDetails,
    coverage = pronunciationCoverage(details);
  return (
    <Card testID="pronunciation.assessment">
      <Block gap="md">
        <Text variant="caption" tone="secondary">
          {new Date(assessment.createdAt).toLocaleString('vi-VN')}
        </Text>
        <Text t18n="pronunciation.estimatedOffline" variant="label" />
        <Text t18n="pronunciation.overall" variant="label" />
        <Text testID="pronunciation.overall">{`${Math.round(
          details.rawScores.overall * 100,
        )}/100`}</Text>
        <Text t18n="pronunciation.accuracy" variant="label" />
        <Text testID="pronunciation.accuracy">{`${Math.round(
          details.rawScores.accuracy * 100,
        )}/100`}</Text>
        <Text
          variant="caption"
          tone="secondary"
        >{`en-US · ${assessment.metadata.provider} · ${details.artifactVersion} · ${details.scoringVersion}`}</Text>
        <Text testID="pronunciation.coverage">{`${translate(
          'pronunciation.coverageWords',
        )} ${coverage.words}/${coverage.totalWords} · ${translate(
          'pronunciation.coveragePhones',
        )} ${coverage.phones}/${coverage.totalPhones}`}</Text>
        <Text
          t18n="pronunciation.coverageNotice"
          tone="secondary"
          variant="bodySmall"
        />
        {!!details.limitations.length && (
          <Text t18n="pronunciation.partialEvidence" tone="secondary" />
        )}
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
      </Block>
    </Card>
  );
}
