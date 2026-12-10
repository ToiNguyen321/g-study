import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import { View } from 'react-native';
import { Icon } from '@/presentation/components/icon';
import { styles } from './styles';
import { useNavigation } from '@react-navigation/native';

import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { FeedbackCard } from '@/presentation/components/feedback-card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { SampleAudioPlayer } from '@/presentation/components/sample-audio-player';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { PronunciationAssessmentPanel } from '@/presentation/features/pronunciation/assessment';
import { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';
import { speakingErrorKey } from '@/presentation/utils/speaking-error';
import { useState } from 'react';
import { useSpeakingResult } from './hook';

export function SpeakingResultContent({
  attemptId,
  assessPronunciation,
  pronunciationError,
}: {
  attemptId: string;
  assessPronunciation?: boolean;
  pronunciationError?: PronunciationError['code'];
}) {
  const model = useSpeakingResult(attemptId);
  const [acousticBusy, setAcousticBusy] = useState(false);
  const [showSample, setShowSample] = useState(false);
  const mistakes = useAttemptMistakes(attemptId);
  const navigation = useNavigation();
  const snapshot = model.result?.kind === 'right' ? model.result.value : null;
  const locked = model.busy || model.sampleBusy || acousticBusy;
  const hasErrors =
    snapshot?.assessments.some(item => item.output.errors.length > 0) ?? false;
  return (
    <>
      <Header
        titleKey="speaking.resultTitle"
        onBack={model.back}
        testID="speaking.result.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="speaking.result.root"
        footer={
          snapshot && (model.canRepeat || model.next) ? (
            <View style={styles.actions}>
              {model.canRepeat && (
                <View style={styles.grow}>
                  <Button
                    t18n="translation.repeat"
                    variant="outline"
                    icon={<Icon name="repeat" tone="action" />}
                    onPress={model.repeat}
                    disabled={locked}
                    testID="speaking.repeat"
                  />
                </View>
              )}
              {model.next && (
                <View style={styles.grow}>
                  <Button
                    t18n="reader.next"
                    onPress={model.goNext}
                    disabled={locked}
                    testID="speaking.next"
                  />
                </View>
              )}
            </View>
          ) : undefined
        }
      >
        {!snapshot ? (
          model.result?.kind === 'left' || model.error ? (
            <ErrorState
              titleKey={speakingErrorKey(
                model.result?.kind === 'left'
                  ? model.result.error
                  : model.error ?? { code: 'storage' },
              )}
              onRetry={model.retry}
            />
          ) : (
            <Loading />
          )
        ) : (
          <Block gap="md">
            <View style={styles.metadata}>
              <Icon name="microphone" tone="action" size="sm" />
              <Text
                t18n={`speaking.mode.${snapshot.attempt.mode}`}
                variant="label"
              />
              <Text variant="caption" tone="secondary">{`${new Date(
                snapshot.attempt.createdAt,
              ).toLocaleString('vi-VN')} · ${(
                snapshot.attempt.asset.durationMs / 1000
              ).toFixed(1)} s`}</Text>
            </View>
            <Card>
              <Block gap="sm">
                <Text t18n="recording.reference" variant="label" />
                <Text testID="speaking.result.reference">
                  {snapshot.attempt.referenceText}
                </Text>
                <Button
                  t18n={
                    model.playing ? 'recording.stopPlayback' : 'recording.play'
                  }
                  variant="outline"
                  icon={
                    <Icon
                      name={model.playing ? 'stop' : 'play'}
                      tone="action"
                    />
                  }
                  disabled={locked}
                  onPress={model.play}
                  testID="speaking.result.play"
                />
              </Block>
            </Card>
            <Button
              t18n={
                showSample
                  ? 'pronunciation.hideSample'
                  : 'pronunciation.showSample'
              }
              variant="ghost"
              selected={showSample}
              disabled={locked || model.playing}
              onPress={() => setShowSample(value => !value)}
              testID="speaking.result.sample.toggle"
            />
            {showSample && !model.playing && !model.busy && !acousticBusy && (
              <SampleAudioPlayer
                source={{
                  ...snapshot.attempt,
                  text: snapshot.attempt.referenceText,
                }}
                cacheOnly
                onActivityChange={model.setSampleBusy}
              />
            )}
            {snapshot.assessments.some(
              assessment => assessment.metadata.provider !== 'pronunciada',
            ) && (
              <Text
                t18n="speaking.uncertainty"
                tone="secondary"
                variant="bodySmall"
              />
            )}

            {mistakes.saveError && (
              <Text
                t18n={mistakeErrorKey(mistakes.saveError)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {!false && model.error && (
              <Text
                t18n={speakingErrorKey(model.error)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <PronunciationAssessmentPanel
              requested={assessPronunciation}
              initialError={pronunciationError}
              key={attemptId}
              attemptId={attemptId}
              disabled={model.busy || model.sampleBusy}
              onActivityChange={setAcousticBusy}
              referenceText={snapshot.attempt.referenceText}
              playing={model.playing}
              onPlayRecording={model.play}
              onStopPreview={model.stopPreview}
            />
            {snapshot.assessments
              .filter(
                assessment => assessment.metadata.provider !== 'pronunciada',
              )
              .map(assessment => (
                <Card key={assessment.id} testID="speaking.assessment">
                  <Block gap="sm">
                    <Text variant="caption" tone="secondary">
                      {new Date(assessment.createdAt).toLocaleString('vi-VN')}
                    </Text>
                    {assessment.output.score !== null && (
                      <Block gap="xs">
                        <Text
                          t18n="translation.estimatedScore"
                          variant="label"
                        />
                        <Text testID="speaking.score">{`${assessment.output.score}/100`}</Text>
                      </Block>
                    )}
                    <Text>{assessment.output.summary}</Text>
                    {assessment.output.transcript && (
                      <Block gap="xs">
                        <Text t18n="speaking.transcript" variant="label" />
                        <Text>{assessment.output.transcript}</Text>
                      </Block>
                    )}
                    {assessment.output.errors.map((issue, index) => (
                      <FeedbackCard
                        key={index}
                        errorTypeKey={`translation.issue.${issue.type}`}
                        original={issue.original}
                        correctionLabelKey="translation.issue.correction"
                        correction={issue.correction}
                        explanation={issue.explanation}
                        saved={mistakes.isSaved(assessment.id, index)}
                        saving={mistakes.isSaving(assessment.id, index)}
                        disabled={mistakes.saving || locked}
                        onSave={() => mistakes.save(assessment.id, index)}
                        saveTestID={`speaking.issue.save.${index}`}
                      />
                    ))}
                    {assessment.output.suggestions.length > 0 && (
                      <Block gap="xs">
                        <Text t18n="translation.suggestions" variant="label" />
                        {assessment.output.suggestions.map(
                          (suggestion, index) => (
                            <Text key={index}>{suggestion}</Text>
                          ),
                        )}
                      </Block>
                    )}
                  </Block>
                </Card>
              ))}
            {hasErrors && (
              <Button
                t18n="mistakes.open"
                variant="outline"
                disabled={locked}
                onPress={() => navigation.navigate('Mistakes')}
                testID="practice.mistakes.open"
              />
            )}
          </Block>
        )}
      </ScreenWrapper>
    </>
  );
}
