import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import { useEffect, useState } from 'react';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { PronunciationHistory } from '../history';
import { pronunciationErrorKey } from '@/presentation/utils/pronunciation-error';

import { usePronunciationAssessment } from './hook';

/** Owns only acoustic actions and their history refresh. The parent owns audio
 * playback/other grading, and receives activity to disable conflicting actions.
 */
export function PronunciationAssessmentPanel({
  attemptId,
  requested = false,
  initialError,
  disabled,
  onActivityChange,
  referenceText,
  playing,
  onPlayRecording,
  onStopPreview,
}: {
  attemptId: string;
  requested?: boolean;
  initialError?: PronunciationError['code'];
  disabled: boolean;
  onActivityChange: (busy: boolean) => void;
  referenceText: string;
  playing: boolean;
  onPlayRecording: () => void;
  onStopPreview: () => void;
}) {
  const [hasResults, setHasResults] = useState(false);
  const model = usePronunciationAssessment(
    attemptId,
    requested,
    disabled || playing,
    initialError,
  );
  useEffect(() => {
    onActivityChange(model.busy);
    return () => onActivityChange(false);
  }, [model.busy, onActivityChange]);
  return (
    <Block gap="md">
      <PronunciationHistory
        attemptId={attemptId}
        refreshRevision={model.revision}
        referenceText={referenceText}
        disabled={disabled || model.busy}
        playing={playing}
        onPlayRecording={onPlayRecording}
        onStopPreview={onStopPreview}
        onResultsChange={setHasResults}
      />
      {model.available && (
        <Block gap="sm">
          {model.qaPreview && (
            <Text
              t18n="pronunciation.previewShort"
              variant="caption"
              tone="secondary"
            />
          )}
          <Text t18n="pronunciation.actionTitle" variant="cardTitle" />
          <Button
            t18n={
              hasResults ? 'pronunciation.reassess' : 'pronunciation.assess'
            }
            onPress={model.assess}
            loading={model.busy}
            disabled={disabled || playing || !model.canStart}
            testID="pronunciation.assess"
          />
          {model.busy && (
            <Button
              t18n="common.cancel"
              onPress={model.cancel}
              variant="outline"
              testID="pronunciation.cancel"
            />
          )}
          {model.error && (
            <Text
              t18n={pronunciationErrorKey(model.error)}
              tone="error"
              accessibilityRole="alert"
            />
          )}
          {(model.error?.code === 'modelMissing' ||
            model.error?.code === 'packPreparing') && (
            <Button
              t18n="pronunciation.modelsTitle"
              variant="outline"
              onPress={model.openResources}
              testID="pronunciation.openResources"
            />
          )}
        </Block>
      )}
    </Block>
  );
}
