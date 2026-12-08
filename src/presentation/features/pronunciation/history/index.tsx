import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { useEffect, useState } from 'react';
import { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';
import { PronunciationFeedback } from '../feedback';

import { PronunciationHistoryRow } from './result-row';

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
  onResultsChange,
}: {
  attemptId: string;
  refreshRevision?: number;
  referenceText: string;
  disabled: boolean;
  playing: boolean;
  onPlayRecording: () => void;
  onStopPreview: () => void;
  onResultsChange?: (hasResults: boolean) => void;
}) {
  const { result, retry } = usePronunciationHistory(attemptId, refreshRevision);
  const mistakes = useAttemptMistakes(attemptId);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [selection, setSelection] = useState<{
    assessmentId: string;
    wordIndex: number;
  } | null>(null);
  useEffect(() => {
    setSelection(null);
    setExpandedId(null);
    onStopPreview();
    return onStopPreview;
  }, [attemptId, refreshRevision, onStopPreview]);
  useEffect(() => {
    if (result?.kind === 'right') onResultsChange?.(result.value.length > 0);
  }, [result, onResultsChange]);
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
  // Repository order is newest first. Mount one detailed result, keeping every
  // earlier immutable assessment accessible without a stack of duplicate cards.
  const latest = result.value[0];
  const visible = result.value.find(item => item.id === expandedId) ?? latest;
  return (
    <Block gap="md">
      <Text
        t18n={
          visible.id === latest.id
            ? 'pronunciation.latestResult'
            : 'pronunciation.selectedResult'
        }
        variant="sectionTitle"
      />
      {visible.id !== latest.id && (
        <Button
          t18n="pronunciation.backToLatest"
          variant="ghost"
          onPress={() => {
            onStopPreview();
            setExpandedId(null);
            setSelection(null);
          }}
          testID="pronunciation.history.latest"
        />
      )}
      {mistakes.saveError && (
        <Text
          t18n={mistakeErrorKey(mistakes.saveError)}
          tone="error"
          accessibilityRole="alert"
        />
      )}
      <PronunciationFeedback
        key={visible.id}
        assessment={visible}
        referenceText={referenceText}
        selected={
          selection?.assessmentId === visible.id ? selection.wordIndex : null
        }
        onSelect={wordIndex => {
          onStopPreview();
          setSelection({ assessmentId: visible.id, wordIndex });
        }}
        mistakes={mistakes}
        disabled={disabled}
        playing={playing}
        onPlayRecording={onPlayRecording}
      />
      {result.value.length > 1 && (
        <Block gap="sm">
          <Text t18n="pronunciation.historyTitle" variant="cardTitle" />
          <Text
            t18n="pronunciation.historyHint"
            tone="secondary"
            variant="bodySmall"
          />
          {result.value.slice(1).map((assessment, index) => (
            <PronunciationHistoryRow
              key={assessment.id}
              assessment={assessment}
              index={index}
              selected={visible.id === assessment.id}
              disabled={disabled}
              onPress={() => {
                onStopPreview();
                setExpandedId(assessment.id);
                setSelection(null);
              }}
            />
          ))}
        </Block>
      )}
    </Block>
  );
}
