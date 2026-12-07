import { useEffect } from 'react';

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
  disabled,
  onActivityChange,
  referenceText,
  playing,
  onPlayRecording,
  onStopPreview,
}: {
  attemptId: string;
  disabled: boolean;
  onActivityChange: (busy: boolean) => void;
  referenceText: string;
  playing: boolean;
  onPlayRecording: () => void;
  onStopPreview: () => void;
}) {
  const model = usePronunciationAssessment(attemptId);
  useEffect(() => {
    onActivityChange(model.busy);
    return () => onActivityChange(false);
  }, [model.busy, onActivityChange]);
  return (
    <Block gap="md">
      {model.available && (
        <Block gap="sm">
          <Text
            t18n="pronunciation.localNotice"
            tone="secondary"
            variant="bodySmall"
          />
          <Button
            t18n="pronunciation.assess"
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
      <PronunciationHistory
        attemptId={attemptId}
        refreshRevision={model.revision}
        referenceText={referenceText}
        disabled={disabled || model.busy}
        playing={playing}
        onPlayRecording={onPlayRecording}
        onStopPreview={onStopPreview}
      />
    </Block>
  );
}
