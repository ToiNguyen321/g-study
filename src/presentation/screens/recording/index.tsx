import { useEffect } from 'react';
import { useStudyInteraction } from '@/presentation/features/analytics/use-study-tracking';
import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import type { RecordingError } from '@/domain/entities/recording/recording';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { SampleAudioPlayer } from '@/presentation/components/sample-audio-player';
import { speakingErrorKey } from '@/presentation/utils/speaking-error';

import { Text } from '@/presentation/components/text';

import { useRecordingViewModel } from './hook';
import type { RecordingParams } from './hook';
import { styles } from './styles';
import { SpeakingAttemptHistory } from './components/attempt-history';

const errors = {
  denied: 'recording.error.denied',
  blocked: 'recording.error.blocked',
  unavailable: 'recording.error.unavailable',
  storage: 'recording.error.storage',
  stale: 'reader.error.stale',
  conflict: 'recording.error.conflict',
  cancelled: 'recording.error.cancelled',
  invalidRecording: 'recording.error.invalid',
} satisfies Record<RecordingError, TranslationKey>;

function duration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function RecordingScreen({ route }: StaticScreenProps<RecordingParams>) {
  const params = route.params ?? { materialId: '', segmentId: '' };
  return <RecordingContent key={JSON.stringify(params)} params={params} />;
}

function RecordingContent({ params }: { params: RecordingParams }) {
  const model = useRecordingViewModel(params);
  const activity = useStudyInteraction('speaking', params.materialId);
  useEffect(() => {
    activity.playback(model.capturing || model.playing);
    return activity.stop;
  }, [activity, model.capturing, model.playing]);
  const locked = model.busy !== null || model.sampleBusy;
  return (
    <>
      <Header
        titleKey="recording.title"
        onBack={model.back}
        testID="recording.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="recording.screen.root"
        footer={
          model.segment &&
          !model.capturing &&
          model.draft?.available && (
            <Block gap="sm">
              {model.pronunciationAvailable && (
                <Button
                  t18n={
                    model.busy === 'assess'
                      ? 'pronunciation.assessing'
                      : 'pronunciation.submitAndAssess'
                  }
                  onPress={model.submitAndAssess}
                  disabled={locked}
                  loading={model.busy === 'submit' || model.busy === 'assess'}
                  testID="pronunciation.submitAndAssess"
                />
              )}
              <Button
                t18n="speaking.submit"
                variant={model.pronunciationAvailable ? 'outline' : 'primary'}
                onPress={() => model.run('submit')}
                disabled={locked}
                loading={model.busy === 'submit' || model.busy === 'assess'}
                testID="speaking.submit"
              />
            </Block>
          )
        }
      >
        {!model.segment ? (
          model.error ? (
            <ErrorState titleKey={errors[model.error]} onRetry={model.retry} />
          ) : (
            <Loading />
          )
        ) : (
          <Block gap="md">
            <Block gap="sm">
              <Text t18n="speaking.mode" variant="label" />
              <View style={styles.actions}>
                {(['listenRepeat', 'readAloud'] as const).map(mode => (
                  <Button
                    key={mode}
                    t18n={`speaking.mode.${mode}`}
                    selected={model.mode === mode}
                    variant={model.mode === mode ? 'secondary' : 'outline'}
                    onPress={() => model.setMode(mode)}
                    disabled={locked || model.capturing || !!model.draft}
                    testID={`speaking.mode.${mode}`}
                  />
                ))}
                <Button
                  t18n="speaking.mode.shadowing"
                  variant="outline"
                  disabled
                  onPress={() => {}}
                  testID="speaking.mode.shadowing"
                />
              </View>
              <Text
                t18n="speaking.shadowingUnavailable"
                variant="bodySmall"
                tone="secondary"
              />
              <Text
                t18n={
                  model.mode === 'listenRepeat'
                    ? 'speaking.listenFirst'
                    : 'speaking.readAloudHelp'
                }
                tone="secondary"
              />
            </Block>
            <Card>
              <Block gap="xs">
                <Text t18n="recording.reference" variant="label" />
                <Text variant="reading">{model.segment.text}</Text>
              </Block>
            </Card>
            <Text
              t18n="recording.private"
              tone="secondary"
              variant="bodySmall"
            />
            {model.interrupted && (
              <Text
                t18n={
                  model.draft
                    ? 'speaking.interrupted'
                    : 'recording.error.cancelled'
                }
                tone="secondary"
                accessibilityLiveRegion="polite"
              />
            )}
            {model.mode === 'listenRepeat' &&
              model.location &&
              !model.capturing &&
              !model.playing &&
              !model.busy && (
                <SampleAudioPlayer
                  onPlaybackChange={activity.playback}
                  source={{ ...model.location, text: model.segment.text }}
                  onActivityChange={model.setSampleBusy}
                />
              )}
            {model.capturing ? (
              <Card>
                <Block gap="md">
                  <Text
                    t18n="recording.active"
                    variant="label"
                    tone="error"
                    accessibilityLiveRegion="polite"
                  />
                  <Text variant="heading" testID="recording.elapsed">
                    {duration(model.elapsed)}
                  </Text>
                  <View style={styles.actions}>
                    {model.pronunciationAvailable && (
                      <Button
                        t18n="pronunciation.finishAndAssess"
                        onPress={model.finishAndAssess}
                        disabled={locked}
                        loading={
                          model.busy === 'finish' || model.busy === 'submit'
                        }
                        testID="pronunciation.finishAndAssess"
                      />
                    )}
                    <Button
                      t18n="recording.finish"
                      variant={
                        model.pronunciationAvailable ? 'outline' : 'primary'
                      }
                      onPress={model.finish}
                      disabled={locked}
                      loading={model.busy === 'finish'}
                      testID="recording.finish"
                    />
                    <Button
                      t18n="recording.cancel"
                      variant="outline"
                      onPress={() => model.run('cancel')}
                      disabled={locked}
                      loading={model.busy === 'cancel'}
                      testID="recording.cancel"
                    />
                  </View>
                </Block>
              </Card>
            ) : (
              <>
                <Button
                  t18n={model.draft ? 'recording.again' : 'recording.start'}
                  onPress={() => model.run('start')}
                  disabled={locked || model.draft === undefined}
                  loading={model.busy === 'start'}
                  testID="recording.start"
                />
                {model.draft && (
                  <Card>
                    <Block gap="sm">
                      <Text
                        t18n="recording.saved"
                        variant="label"
                        testID="recording.saved"
                      />
                      <Text testID="recording.saved.duration">
                        {duration(model.draft.asset.durationMs)}
                      </Text>
                      {model.draft.available ? (
                        <Button
                          t18n={
                            model.playing
                              ? 'recording.stopPlayback'
                              : 'recording.play'
                          }
                          variant="outline"
                          onPress={() => model.run('play')}
                          disabled={locked}
                          loading={model.busy === 'play'}
                          testID="recording.play"
                        />
                      ) : (
                        <Text t18n="recording.missing" tone="secondary" />
                      )}
                    </Block>
                  </Card>
                )}
              </>
            )}
            {model.submitError && (
              <Text
                t18n={speakingErrorKey(model.submitError)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.error && (
              <Text
                t18n={errors[model.error]}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.error === 'blocked' && (
              <Button
                t18n="recording.openSettings"
                variant="outline"
                onPress={model.settings}
                testID="recording.settings"
              />
            )}
            {model.error === 'conflict' && (
              <Button
                t18n="common.retry"
                variant="outline"
                onPress={model.retry}
                testID="recording.reload"
              />
            )}
            {model.historyError && (
              <ErrorState
                titleKey={speakingErrorKey(model.historyError)}
                onRetry={model.retryHistory}
              />
            )}
            {(model.history.length > 0 || model.historyPage > 0) && (
              <Block gap="sm">
                <Text t18n="speaking.history" variant="sectionTitle" />
                <SpeakingAttemptHistory
                  attempts={model.history}
                  disabled={locked || model.capturing}
                  onOpen={model.openResult}
                />
                {model.historyPage > 0 && (
                  <Button
                    t18n="translation.history.previous"
                    variant="outline"
                    onPress={() => model.pageHistory(-1)}
                    disabled={locked || model.capturing}
                  />
                )}
                {model.hasMore && (
                  <Button
                    t18n="translation.history.next"
                    variant="outline"
                    onPress={() => model.pageHistory(1)}
                    disabled={locked || model.capturing}
                  />
                )}
              </Block>
            )}
            {model.cleanupFailed && (
              <Text t18n="recording.cleanupFailed" tone="secondary" />
            )}
          </Block>
        )}
      </ScreenWrapper>
    </>
  );
}
