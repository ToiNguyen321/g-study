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
import { Text } from '@/presentation/components/text';

import { useRecordingViewModel } from './hook';
import type { RecordingParams } from './hook';
import { styles } from './styles';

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
  const locked = model.busy !== null;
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
      >
        {!model.segment ? (
          model.error ? (
            <ErrorState titleKey={errors[model.error]} onRetry={model.retry} />
          ) : (
            <Loading />
          )
        ) : (
          <Block gap="md">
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
                    <Button
                      t18n="recording.finish"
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
            {model.cleanupFailed && (
              <Text t18n="recording.cleanupFailed" tone="secondary" />
            )}
          </Block>
        )}
      </ScreenWrapper>
    </>
  );
}
