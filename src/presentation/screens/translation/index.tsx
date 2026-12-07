import { useEffect } from 'react';
import { useStudyInteraction } from '@/presentation/features/analytics/use-study-tracking';
import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import { translationTextLimit } from '@/domain/entities/translation/translation';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';

import { useTranslationViewModel } from './hook';
import type { TranslationParams } from './hook';
import { styles } from './styles';

export function TranslationScreen({
  route,
}: StaticScreenProps<TranslationParams>) {
  const params = route.params ?? { materialId: '', segmentId: '' };
  return <TranslationContent key={JSON.stringify(params)} params={params} />;
}

function TranslationContent({ params }: { params: TranslationParams }) {
  const model = useTranslationViewModel(params);
  const locked = model.busy !== undefined || model.change !== null;
  const { attempt } = model;
  const activity = useStudyInteraction(
    'translation',
    params.materialId,
    undefined,
    attempt?.id,
  );
  useEffect(() => {
    if (locked || attempt?.status !== 'draft') activity.stop();
  }, [locked, attempt?.status, activity]);
  return (
    <>
      <Header
        titleKey="translation.title"
        onBack={model.back}
        testID="translation.header"
      />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="translation.screen.root"
        onContentInteraction={() => {
          if (!locked && attempt?.status === 'draft') activity.touch();
        }}
        footer={
          model.change ? (
            <Card>
              <Block gap="sm">
                <Text t18n="translation.discard" accessibilityRole="alert" />
                <Button
                  t18n="library.editor.discard"
                  variant="destructive"
                  onPress={model.confirmDiscard}
                  testID="translation.discard"
                />
                <Button
                  t18n="common.continueEditing"
                  variant="outline"
                  onPress={model.stay}
                />
              </Block>
            </Card>
          ) : (
            !model.documentError &&
            model.result?.kind === 'right' &&
            attempt?.status === 'draft' && (
              <Block gap="sm">
                <Button
                  t18n="translation.saveDraft"
                  variant="outline"
                  onPress={() => model.save(false)}
                  disabled={locked || model.answer === attempt.userAnswer}
                  loading={model.busy === 'save'}
                  testID="translation.draft.save"
                />
                <Button
                  t18n="translation.submit"
                  onPress={() => model.save(true)}
                  disabled={locked || model.answer.trim().length === 0}
                  loading={model.busy === 'submit'}
                  testID="translation.submit"
                />
              </Block>
            )
          )
        }
      >
        <Block gap="md">
          {model.documentError ? (
            <ErrorState
              titleKey={translationErrorKey(model.documentError)}
              onRetry={model.retry}
            />
          ) : (
            <>
              {model.position > 0 && (
                <Text variant="caption">{`${translate('reader.sentence')} ${
                  model.position
                }/${model.total}`}</Text>
              )}
              <View style={styles.options}>
                <Button
                  t18n="translation.forward"
                  selected={model.direction === 'forward'}
                  variant={
                    model.direction === 'forward' ? 'secondary' : 'outline'
                  }
                  testID="translation.direction.forward"
                  disabled={locked}
                  onPress={() => model.switchDirection('forward')}
                />
                <Button
                  t18n="translation.reverse"
                  selected={model.direction === 'reverse'}
                  variant={
                    model.direction === 'reverse' ? 'secondary' : 'outline'
                  }
                  testID="translation.direction.reverse"
                  disabled={locked}
                  onPress={() => model.switchDirection('reverse')}
                />
              </View>
              {!model.result ? (
                <Loading />
              ) : model.result.kind === 'left' ? (
                model.result.error.code === 'missingTranslation' ? (
                  <Card>
                    <Block gap="sm">
                      <Text t18n="translation.missingReverse" />
                      <Button
                        t18n="reader.addTranslation"
                        onPress={model.addTranslation}
                        testID="translation.reverse.addSource"
                      />
                    </Block>
                  </Card>
                ) : (
                  <ErrorState
                    titleKey={translationErrorKey(model.result.error)}
                    onRetry={model.retry}
                  />
                )
              ) : (
                attempt && (
                  <>
                    <Card>
                      <Block gap="xs">
                        <Text t18n="translation.prompt" variant="label" />
                        <Text variant="reading" testID="translation.prompt">
                          {attempt.referenceText}
                        </Text>
                      </Block>
                    </Card>
                    {attempt.status === 'draft' ? (
                      <>
                        <Input
                          labelKey="translation.answer"
                          value={model.answer}
                          multiline
                          maxLength={translationTextLimit}
                          onChangeText={value => {
                            activity.touch();
                            model.changeAnswer(value);
                          }}
                          disabled={locked}
                          testID="translation.answer"
                        />
                        {attempt.userAnswer === model.answer &&
                          model.answer.length > 0 && (
                            <Text
                              t18n="translation.draftSaved"
                              tone="secondary"
                              accessibilityLiveRegion="polite"
                            />
                          )}
                        {model.error && (
                          <Text
                            t18n={translationErrorKey(model.error)}
                            tone="error"
                            accessibilityRole="alert"
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <Button
                          t18n="translation.viewResult"
                          onPress={() => model.viewResult(attempt.id)}
                          testID="translation.result.open"
                        />
                        <Button
                          t18n="translation.repeat"
                          variant="outline"
                          onPress={model.restart}
                          testID="translation.repeat"
                        />
                      </>
                    )}
                  </>
                )
              )}
            </>
          )}
          {model.history?.kind === 'left' && (
            <ErrorState
              titleKey={translationErrorKey(model.history.error)}
              onRetry={model.retryHistory}
            />
          )}
          {model.history?.kind === 'right' &&
            (model.history.value.items.length > 0 || model.historyPage > 0) && (
              <Block gap="xs">
                <Text t18n="translation.history" variant="sectionTitle" />
                {model.history.value.items.map(item => (
                  <Button
                    key={item.id}
                    text={`${new Date(item.updatedAt).toLocaleString(
                      'vi-VN',
                    )} · ${item.promptPreview}`}
                    variant="outline"
                    onPress={() => model.viewResult(item.id)}
                    disabled={locked || model.dirty}
                    testID="translation.history.item"
                  />
                ))}
                <View style={styles.options}>
                  {model.historyPage > 0 && (
                    <Button
                      variant="outline"
                      t18n="translation.history.previous"
                      onPress={() => model.changeHistoryPage(-1)}
                    />
                  )}
                  {model.history.value.hasMore && (
                    <Button
                      variant="outline"
                      t18n="translation.history.next"
                      onPress={() => model.changeHistoryPage(1)}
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
