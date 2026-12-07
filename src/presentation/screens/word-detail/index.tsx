import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import type { WordReviewSchedule } from '@/domain/entities/review/study';
import { vocabularyStatuses } from '@/domain/entities/vocabulary/vocabulary';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { DictionaryAttribution } from '@/presentation/components/dictionary-attribution';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useOfflineClip } from '@/presentation/hooks/use-offline-clip';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';
import { reviewErrorKey } from '@/presentation/utils/review-error';
import {
  vocabularyErrorKey,
  vocabularyStatusLabels,
  vocabularyTypeLabels,
} from '@/presentation/components/vocabulary-editor/labels';

import { useWordDetailViewModel } from './hook';
import { styles } from './styles';

export function WordDetailScreen({
  route,
}: StaticScreenProps<{ vocabularyId: string }>) {
  const vocabularyId = route.params?.vocabularyId ?? '';
  return <WordDetail key={vocabularyId} id={vocabularyId} />;
}

function WordDetail({ id }: { id: string }) {
  const model = useWordDetailViewModel(id);
  const speech = useOfflineClip();
  const { result, word } = model;

  function showStatuses() {
    model.showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          {vocabularyStatuses.map(status => (
            <Button
              key={status}
              t18n={vocabularyStatusLabels[status]}
              selected={word?.status === status}
              variant={word?.status === status ? 'secondary' : 'outline'}
              onPress={() => {
                dismiss();
                model.setStatus(status);
              }}
              testID={`vocabulary.detail.status.${status}`}
            />
          ))}
        </Block>
      ),
      { titleKey: 'vocabulary.status.change', scroll: true },
    );
  }

  function confirmArchive() {
    model.showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text
            t18n={
              word?.archived
                ? 'vocabulary.restoreConfirm'
                : 'vocabulary.archiveConfirm'
            }
          />
          <Button
            t18n={word?.archived ? 'vocabulary.restore' : 'vocabulary.archive'}
            variant={word?.archived ? 'primary' : 'destructive'}
            testID="vocabulary.detail.confirmArchive"
            onPress={() => {
              dismiss();
              model.toggleArchive();
            }}
          />
        </Block>
      ),
      {
        titleKey: word?.archived ? 'vocabulary.restore' : 'vocabulary.archive',
      },
    );
  }

  function confirmReviewSuspension(schedule: WordReviewSchedule) {
    if (!schedule.active) {
      model.toggleReviewSuspension(schedule.direction);
      return;
    }
    model.showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Text t18n="review.study.suspendConfirm" />
          <Button
            t18n="review.study.suspendWord"
            onPress={() => {
              dismiss();
              model.toggleReviewSuspension(schedule.direction);
            }}
          />
        </Block>
      ),
      { titleKey: 'review.study.suspendWord' },
    );
  }

  return (
    <>
      <Header
        titleKey="vocabulary.detail"
        onBack={model.goBack}
        testID="vocabulary.detail.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="vocabulary.detail"
      >
        {result === null ? (
          <Loading testID="vocabulary.detail.loading" />
        ) : result.kind === 'left' ? (
          <ErrorState
            titleKey={vocabularyErrorKey(result.error)}
            onRetry={model.reload}
          />
        ) : (
          word && (
            <Block gap="xl">
              <Card>
                <Block gap="md">
                  <Block gap="xs">
                    <Text variant="display">{word.surfaceForm}</Text>
                    <Text
                      t18n={vocabularyTypeLabels[word.type]}
                      tone="secondary"
                    />
                    <Text
                      t18n={vocabularyStatusLabels[word.status]}
                      variant="label"
                    />
                    {word.archived && (
                      <Text t18n="vocabulary.archived" variant="label" />
                    )}
                    {word.lemma && <Text>{word.lemma}</Text>}
                    {word.phonetic && <Text>{word.phonetic}</Text>}
                    <Button
                      t18n={
                        speech.playback?.key === `vocabulary:${word.id}` &&
                        speech.playback.status === 'playing'
                          ? 'offlineTts.stop'
                          : 'offlineTts.playWord'
                      }
                      loading={
                        speech.playback?.key === `vocabulary:${word.id}` &&
                        speech.playback.status === 'preparing'
                      }
                      variant="outline"
                      icon={<Icon name="volume" size="sm" tone="action" />}
                      onPress={() =>
                        speech.play({
                          kind: 'vocabulary',
                          ref: word.id,
                          text: word.surfaceForm,
                        })
                      }
                      testID="vocabulary.detail.offlineAudio"
                    />
                    {speech.error && (
                      <Block gap="xs">
                        <Text
                          t18n={offlineTtsErrorKey(speech.error)}
                          tone="error"
                          accessibilityRole="alert"
                        />
                        {speech.error.code === 'offlineModelMissing' && (
                          <Button
                            t18n="offlineTts.manageModels"
                            variant="outline"
                            onPress={model.openOfflineModels}
                          />
                        )}
                      </Block>
                    )}
                    {word.partOfSpeech && <Text>{word.partOfSpeech}</Text>}
                    {word.personalNote && <Text>{word.personalNote}</Text>}
                  </Block>
                  {model.error && (
                    <Text
                      t18n={vocabularyErrorKey(model.error)}
                      tone="error"
                      accessibilityRole="alert"
                    />
                  )}
                  <View style={styles.actions}>
                    {!word.archived && (
                      <>
                        <Button
                          t18n="vocabulary.edit"
                          variant="outline"
                          disabled={model.saving}
                          onPress={model.editWord}
                          testID="vocabulary.detail.edit"
                        />
                        <Button
                          t18n="vocabulary.status.change"
                          variant="outline"
                          disabled={model.saving}
                          onPress={showStatuses}
                          testID="vocabulary.detail.status"
                        />
                      </>
                    )}
                    <Button
                      t18n={
                        word.archived
                          ? 'vocabulary.restore'
                          : 'vocabulary.archive'
                      }
                      variant="outline"
                      disabled={model.saving}
                      onPress={confirmArchive}
                      testID="vocabulary.detail.archive"
                    />
                  </View>
                </Block>
              </Card>
              {model.reviewError && (
                <Text
                  t18n={reviewErrorKey(model.reviewError)}
                  tone="error"
                  accessibilityRole="alert"
                />
              )}
              {word.senses.length > 0 && (
                <Card>
                  <Block gap="sm">
                    <Text
                      t18n="review.study.wordSchedule"
                      variant="cardTitle"
                    />
                    {model.reviewSchedule.map(schedule => (
                      <Block key={schedule.direction} gap="xs">
                        <Text
                          t18n={
                            schedule.direction === 'targetToExplanation'
                              ? 'review.study.recognition'
                              : 'review.study.production'
                          }
                          variant="label"
                        />
                        {schedule.nextDue ? (
                          <Text tone="secondary">
                            {new Date(schedule.nextDue).toLocaleString()}
                          </Text>
                        ) : (
                          <Text
                            t18n={
                              schedule.suspended
                                ? 'review.study.suspended'
                                : 'review.study.filter.new'
                            }
                            tone="secondary"
                          />
                        )}
                        {!word.archived &&
                          (schedule.active > 0 || schedule.suspended > 0) && (
                            <Button
                              t18n={
                                schedule.active > 0
                                  ? 'review.study.suspendWord'
                                  : 'review.study.resumeWord'
                              }
                              variant="outline"
                              disabled={model.saving}
                              onPress={() => confirmReviewSuspension(schedule)}
                              testID={
                                'vocabulary.detail.reviewSuspension.' +
                                schedule.direction
                              }
                            />
                          )}
                      </Block>
                    ))}
                  </Block>
                </Card>
              )}
              <Block gap="md">
                <Text
                  t18n="vocabulary.meaning"
                  variant="sectionTitle"
                  accessibilityRole="header"
                />
                {word.senses.length === 0 && (
                  <Text t18n="vocabulary.noMeaning" tone="secondary" />
                )}
                {word.senses.map(sense => (
                  <Card key={sense.id}>
                    <Block gap="xs">
                      <Text variant="cardTitle">{sense.meaning}</Text>
                      <DictionaryAttribution source={sense.sourceAttribution} />
                      {sense.definition && <Text>{sense.definition}</Text>}
                      {sense.example && <Text>{sense.example}</Text>}
                      {sense.example && (
                        <Button
                          t18n={
                            speech.playback?.key === `example:${sense.id}` &&
                            speech.playback.status === 'playing'
                              ? 'offlineTts.stop'
                              : 'offlineTts.playExample'
                          }
                          loading={
                            speech.playback?.key === `example:${sense.id}` &&
                            speech.playback.status === 'preparing'
                          }
                          variant="outline"
                          icon={<Icon name="volume" size="sm" tone="action" />}
                          onPress={() =>
                            speech.play({
                              kind: 'example',
                              ref: sense.id,
                              text: sense.example,
                            })
                          }
                          testID="vocabulary.detail.exampleAudio"
                        />
                      )}
                      {sense.exampleTranslation && (
                        <Text tone="secondary">{sense.exampleTranslation}</Text>
                      )}
                      {!word.archived && (
                        <Button
                          t18n="review.study.singleWord"
                          variant="outline"
                          onPress={() => model.reviewSense(sense.id)}
                          testID="vocabulary.detail.study"
                        />
                      )}
                      {!word.archived && (
                        <Button
                          t18n="vocabulary.editSense"
                          variant="outline"
                          onPress={() => model.editSense(sense)}
                          disabled={model.saving}
                          testID="vocabulary.detail.editSense"
                        />
                      )}
                    </Block>
                  </Card>
                ))}
                {!word.archived && (
                  <Button
                    t18n="vocabulary.addSense"
                    onPress={() => model.editSense()}
                    disabled={model.saving}
                    testID="vocabulary.detail.addSense"
                  />
                )}
              </Block>
              {word.occurrences.length > 0 && (
                <Block gap="md">
                  <Text
                    t18n="vocabulary.context"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  {word.occurrences.map(occurrence => (
                    <Card key={occurrence.id}>
                      <Block gap="xs">
                        <Text variant="cardTitle">
                          {occurrence.materialTitle}
                        </Text>
                        <Text tone="secondary">
                          {occurrence.contextSnapshot}
                        </Text>
                        <Text
                          t18n="reader.annotation.selection"
                          variant="label"
                        />
                        <Text>{occurrence.text}</Text>

                        {occurrence.currentSource ? (
                          <Button
                            t18n="vocabulary.openSource"
                            variant="outline"
                            onPress={() => model.openSource(occurrence)}
                            testID="vocabulary.detail.source"
                          />
                        ) : (
                          <Text
                            t18n="vocabulary.history"
                            tone="secondary"
                            testID="vocabulary.detail.snapshot"
                          />
                        )}
                      </Block>
                    </Card>
                  ))}
                </Block>
              )}
              {word.nextDueAt && (
                <Block gap="xs">
                  <Text
                    t18n="vocabulary.due"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <Text>{new Date(word.nextDueAt).toLocaleDateString()}</Text>
                </Block>
              )}
            </Block>
          )
        )}
      </ScreenWrapper>
    </>
  );
}
