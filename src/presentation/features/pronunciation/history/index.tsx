import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { useEffect, useState } from 'react';
import { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';
import { PronunciationFeedback } from '../feedback';

import { usePronunciationHistory } from './hook';

/** Stored acoustic summaries remain readable without the native engine/pack.
 * Phone drilldown and training recommendations are owned by T27.
 */
export function PronunciationHistory({
  attemptId,
  refreshRevision = 0,
  referenceText,
  disabled,
  playing,
  onPlayRecording,
  onStopPreview,
}: {
  attemptId: string;
  refreshRevision?: number;
  referenceText: string;
  disabled: boolean;
  playing: boolean;
  onPlayRecording: () => void;
  onStopPreview: () => void;
}) {
  const { result, retry } = usePronunciationHistory(attemptId, refreshRevision);
  const mistakes = useAttemptMistakes(attemptId);
  const [selection, setSelection] = useState<{
    assessmentId: string;
    wordIndex: number;
  } | null>(null);
  useEffect(() => {
    setSelection(null);
    onStopPreview();
    return onStopPreview;
  }, [attemptId, refreshRevision, onStopPreview]);
  if (!result || (result.kind === 'right' && !result.value.length)) return null;
  if (result.kind === 'left')
    return (
      <Card>
        <Block gap="sm">
          <Text
            t18n={
              result.error.code === 'unsupportedVersion'
                ? 'pronunciation.newerVersion'
                : 'pronunciation.historyError'
            }
            tone="error"
            accessibilityRole="alert"
          />
          <Button t18n="common.retry" onPress={retry} variant="outline" />
        </Block>
      </Card>
    );
  return (
    <Block gap="md">
      <Text t18n="pronunciation.history" variant="sectionTitle" />
      <Text
        t18n="pronunciation.scoreNotice"
        variant="bodySmall"
        tone="secondary"
      />
      {mistakes.saveError && (
        <Text
          t18n={mistakeErrorKey(mistakes.saveError)}
          tone="error"
          accessibilityRole="alert"
        />
      )}
      {result.value.map(assessment => (
        <PronunciationFeedback
          key={assessment.id}
          assessment={assessment}
          referenceText={referenceText}
          selected={
            selection?.assessmentId === assessment.id
              ? selection.wordIndex
              : null
          }
          onSelect={wordIndex => {
            onStopPreview();
            setSelection({ assessmentId: assessment.id, wordIndex });
          }}
          mistakes={mistakes}
          disabled={disabled}
          playing={playing}
          onPlayRecording={onPlayRecording}
        />
      ))}
    </Block>
  );
}
