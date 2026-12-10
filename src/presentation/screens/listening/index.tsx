import { useEffect, useState } from 'react';
import { useStudyInteraction } from '@/presentation/features/analytics/use-study-tracking';
import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import { dictationTextLimit } from '@/domain/entities/dictation/dictation';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { SampleAudioPlayer } from '@/presentation/components/sample-audio-player';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { useListeningViewModel } from './hook';
import type { ListeningParams } from './hook';
import { dictationErrorKeys } from '@/presentation/utils/dictation-error';
import { styles } from './styles';

export function ListeningScreen({ route }: StaticScreenProps<ListeningParams>) {
  const params = route.params ?? { materialId: '', segmentId: '' };
  return <ListeningContent key={JSON.stringify(params)} params={params} />;
}

function ListeningContent({ params }: { params: ListeningParams }) {
  const model = useListeningViewModel(params);
  const activity = useStudyInteraction(
    model.mode === 'dictation' ? 'dictation' : 'listening',
    params.materialId,
    undefined,
    model.mode === 'dictation' ? model.attempt?.id : undefined,
  );
  useEffect(() => {
    if (model.busy || model.attempt?.status === 'submitted') activity.stop();
  }, [model.busy, model.attempt?.status, activity]);
  const draftLoading = model.mode === 'dictation' && model.draft === null;
  const locked =
    model.busy !== null || model.confirmMove !== null || draftLoading;
  const [playerHeight, setPlayerHeight] = useState(0);
  const { attempt, source } = model;

  return (
    <>
      <Header
        titleKey="listening.title"
        onBack={model.back}
        testID="listening.header"
      />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="listening.screen.root"
        onContentInteraction={() => {
          if (
            model.mode === 'dictation' &&
            !model.busy &&
            model.attempt?.status === 'draft'
          )
            activity.touch();
        }}
        footer={
          model.confirmMove ? (
            <Card>
              <Block gap="sm">
                <Text t18n="translation.discard" accessibilityRole="alert" />
                <Button
                  t18n="library.editor.discard"
                  variant="destructive"
                  onPress={model.discard}
                  testID="listening.discard"
                />
                <Button
                  t18n="common.continueEditing"
                  variant="outline"
                  onPress={model.stay}
                  testID="listening.stay"
                />
              </Block>
            </Card>
          ) : (
            !model.loadError &&
            !!source &&
            model.mode === 'dictation' &&
            (draftLoading ||
              (model.draft?.kind === 'right' &&
                attempt?.status === 'draft')) && (
              <Block gap="sm">
                <Button
                  t18n="translation.saveDraft"
                  variant="outline"
                  disabled={locked || !model.dirty}
                  loading={model.busy === 'save'}
                  onPress={() => model.write('save')}
                  testID="listening.draft.save"
                />
                <Button
                  t18n="translation.submit"
                  disabled={locked}
                  loading={model.busy === 'submit'}
                  onPress={() => model.write('submit')}
                  testID="listening.submit"
                />
              </Block>
            )
          )
        }
      >
        <Block gap="md">
          {model.loadError ? (
            <ErrorState
              titleKey={dictationErrorKeys[model.loadError]}
              onRetry={model.retryDocument}
            />
          ) : !source ? (
            <Loading />
          ) : (
            <>
              <Text
                accessibilityLiveRegion="polite"
                variant="caption"
                testID="listening.position"
              >
                {`${translate('reader.sentence')} ${model.index + 1}/${
                  model.total
                }`}
              </Text>
              <View style={styles.row}>
                <Button
                  t18n="listening.listen"
                  variant={model.mode === 'listen' ? 'secondary' : 'outline'}
                  selected={model.mode === 'listen'}
                  disabled={locked}
                  onPress={() => model.selectMode('listen')}
                  testID="listening.mode.listen"
                />
                <Button
                  t18n="listening.dictation"
                  variant={model.mode === 'dictation' ? 'secondary' : 'outline'}
                  selected={model.mode === 'dictation'}
                  disabled={locked}
                  onPress={() => model.selectMode('dictation')}
                  testID="listening.mode.dictation"
                />
              </View>
              <View
                onLayout={event => {
                  const height = event.nativeEvent.layout.height;
                  setPlayerHeight(value => Math.max(value, height));
                }}
                style={{ minHeight: playerHeight }}
              >
                <SampleAudioPlayer
                  onPlaybackChange={activity.playback}
                  source={source}
                />
              </View>
              {model.mode === 'listen' && (
                <Button
                  t18n="offlineTts.lesson"
                  variant="outline"
                  disabled={locked}
                  onPress={model.openOfflineAudio}
                  testID="listening.audio.offline"
                />
              )}
              <View style={styles.row}>
                <Button
                  t18n="reader.previous"
                  variant="outline"
                  disabled={locked || model.index <= 0}
                  onPress={() => model.move(model.index - 1)}
                  testID="listening.previous"
                />
                <Button
                  t18n="reader.next"
                  variant="outline"
                  disabled={locked || model.index + 1 >= model.total}
                  onPress={() => model.move(model.index + 1)}
                  testID="listening.next"
                />
              </View>
              {(model.mode === 'listen' || attempt?.status === 'draft') && (
                <>
                  <Button
                    t18n={
                      model.showTranscript
                        ? 'listening.hideTranscript'
                        : 'listening.showTranscript'
                    }
                    variant="outline"
                    disabled={locked}
                    loading={model.busy === 'reveal'}
                    onPress={model.toggleTranscript}
                    testID="listening.transcript.toggle"
                  />
                  {model.showTranscript && (
                    <Card>
                      <Text variant="reading" testID="listening.transcript">
                        {attempt?.referenceText ?? source.text}
                      </Text>
                    </Card>
                  )}
                </>
              )}
              {model.mode === 'dictation' && (
                <>
                  {!model.draft ? (
                    <Input
                      labelKey="listening.answer"
                      value=""
                      onChangeText={model.changeAnswer}
                      multiline
                      disabled
                      testID="listening.answer.loading"
                    />
                  ) : model.draft.kind === 'left' ? (
                    <ErrorState
                      titleKey={dictationErrorKeys[model.draft.error.code]}
                      onRetry={model.retryDraft}
                    />
                  ) : attempt?.status === 'draft' ? (
                    <>
                      <Input
                        labelKey="listening.answer"
                        value={model.answer}
                        onChangeText={value => {
                          activity.touch();
                          model.changeAnswer(value);
                        }}
                        multiline
                        maxLength={dictationTextLimit}
                        autoCorrect={false}
                        autoCapitalize="none"
                        disabled={locked}
                        testID="listening.answer"
                      />
                      {(attempt.transcriptRevealed || model.seenTranscript) && (
                        <Text
                          t18n="listening.assisted"
                          tone="secondary"
                          variant="caption"
                          testID="listening.assisted"
                        />
                      )}
                      {!model.dirty && model.answer.length > 0 && (
                        <Text
                          t18n="translation.draftSaved"
                          tone="secondary"
                          accessibilityLiveRegion="polite"
                        />
                      )}
                    </>
                  ) : (
                    attempt && (
                      <>
                        <Button
                          t18n="translation.viewResult"
                          disabled={locked}
                          onPress={() => model.openResult(attempt.id)}
                          testID="listening.result.open"
                        />
                        <Button
                          t18n="translation.repeat"
                          variant="outline"
                          disabled={locked}
                          onPress={model.restart}
                          testID="listening.repeat"
                        />
                      </>
                    )
                  )}
                </>
              )}
            </>
          )}
          {model.error && (
            <Text
              t18n={dictationErrorKeys[model.error]}
              tone="error"
              accessibilityRole="alert"
            />
          )}
          {model.mode === 'dictation' && model.history?.kind === 'left' && (
            <ErrorState
              titleKey={dictationErrorKeys[model.history.error.code]}
              onRetry={model.retryHistory}
            />
          )}
          {model.mode === 'dictation' &&
            model.history?.kind === 'right' &&
            (model.history.value.items.length > 0 || model.historyPage > 0) && (
              <Block gap="xs">
                <Text t18n="listening.history" variant="sectionTitle" />
                {model.history.value.items.map(item => (
                  <Button
                    key={item.id}
                    variant="outline"
                    disabled={locked || model.dirty}
                    text={`${translate('reader.sentence')} ${
                      item.sentence
                    } · ${new Date(item.updatedAt).toLocaleString('vi-VN')}`}
                    onPress={() => model.openResult(item.id)}
                    testID="listening.history.item"
                  />
                ))}
                <View style={styles.row}>
                  {model.historyPage > 0 && (
                    <Button
                      t18n="translation.history.previous"
                      variant="outline"
                      onPress={() => model.pageHistory(-1)}
                    />
                  )}
                  {model.history.value.hasMore && (
                    <Button
                      t18n="translation.history.next"
                      variant="outline"
                      onPress={() => model.pageHistory(1)}
                    />
                  )}
                </View>
              </Block>
            )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
