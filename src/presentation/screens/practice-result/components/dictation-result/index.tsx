import { useNavigation } from '@react-navigation/native';

import type { DictationEdit } from '@/domain/entities/dictation/dictation';
import type { TranslationKey } from '@/locales/i18n';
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
import { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';
import { dictationErrorKeys } from '@/presentation/utils/dictation-error';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';

import { useDictationResult } from './hook';

const editLabels = {
  missing: 'listening.edit.missing',
  extra: 'listening.edit.extra',
  replacement: 'listening.edit.replacement',
} satisfies Record<DictationEdit['kind'], TranslationKey>;

export function DictationResultContent({ attemptId }: { attemptId: string }) {
  const model = useDictationResult(attemptId);
  const mistakes = useAttemptMistakes(attemptId);
  const navigation = useNavigation();
  const snapshot = model.snapshot;
  return (
    <>
      <Header
        titleKey="listening.resultTitle"
        onBack={model.back}
        testID="listening.result.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="listening.result.root"
      >
        {snapshot === null ? (
          <Loading />
        ) : snapshot.kind === 'left' ? (
          <ErrorState
            titleKey={dictationErrorKeys[snapshot.error.code]}
            onRetry={model.retry}
          />
        ) : (
          <Block gap="md">
            <Card>
              <Block gap="xs">
                <Text t18n="listening.textMatch" variant="label" />
                <Text
                  variant="heading"
                  testID="listening.result.score"
                >{`${snapshot.value.assessment.score}%`}</Text>
                {snapshot.value.attempt.transcriptRevealed && (
                  <Text
                    t18n="listening.assisted"
                    tone="secondary"
                    testID="listening.result.assisted"
                  />
                )}
              </Block>
            </Card>
            <Card>
              <Block gap="sm">
                <Text t18n="listening.transcript" variant="label" />
                <Text variant="reading" testID="listening.result.transcript">
                  {snapshot.value.attempt.referenceText}
                </Text>
                <Text t18n="listening.answer" variant="label" />
                {snapshot.value.attempt.userAnswer.trim() ? (
                  <Text testID="listening.result.answer">
                    {snapshot.value.attempt.userAnswer}
                  </Text>
                ) : (
                  <Text t18n="listening.emptyAnswer" tone="secondary" />
                )}
              </Block>
            </Card>
            <Text t18n="listening.differences" variant="sectionTitle" />
            {mistakes.saveError && (
              <Text
                t18n={mistakeErrorKey(mistakes.saveError)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {snapshot.value.assessment.edits.length === 0 ? (
              <Text t18n="listening.exactMatch" tone="secondary" />
            ) : (
              <>
                {model.edits.map((edit, index) => {
                  const errorIndex = model.editOffset + index;
                  const assessmentId = snapshot.value.assessment.id;
                  return (
                    <Card
                      key={errorIndex}
                      testID={`listening.result.edit.${edit.kind}`}
                    >
                      <FeedbackCard
                        errorTypeKey={editLabels[edit.kind]}
                        original={
                          edit.kind === 'missing' ? undefined : edit.actual
                        }
                        originalLabelKey={
                          edit.kind === 'missing'
                            ? undefined
                            : 'mistakes.original'
                        }
                        correction={
                          edit.kind === 'extra' ? undefined : edit.expected
                        }
                        correctionLabelKey={
                          edit.kind === 'extra'
                            ? undefined
                            : 'mistakes.correction'
                        }
                        saved={mistakes.isSaved(assessmentId, errorIndex)}
                        saving={mistakes.isSaving(assessmentId, errorIndex)}
                        disabled={mistakes.saving}
                        onSave={() => mistakes.save(assessmentId, errorIndex)}
                        saveTestID={`listening.edit.save.${errorIndex}`}
                      />
                    </Card>
                  );
                })}
                <Button
                  t18n="mistakes.open"
                  variant="outline"
                  onPress={() => navigation.navigate('Mistakes')}
                  testID="practice.mistakes.open"
                />
              </>
            )}
            {(model.canPreviousEdits || model.canNextEdits) && (
              <Block gap="xs">
                {model.canPreviousEdits && (
                  <Button
                    t18n="reader.previous"
                    variant="outline"
                    onPress={() => model.pageEdits(-1)}
                  />
                )}
                {model.canNextEdits && (
                  <Button
                    t18n="reader.next"
                    variant="outline"
                    onPress={() => model.pageEdits(1)}
                  />
                )}
              </Block>
            )}
            <Button
              t18n={model.showAudio ? 'sampleAudio.hide' : 'sampleAudio.title'}
              variant="outline"
              onPress={model.toggleAudio}
              testID="listening.result.audio"
            />
            {model.showAudio && (
              <SampleAudioPlayer
                cacheOnly
                source={{
                  materialId: snapshot.value.attempt.materialId,
                  segmentId: snapshot.value.attempt.segmentId,
                  contentVersion: snapshot.value.attempt.contentVersion,
                  text: snapshot.value.attempt.referenceText,
                }}
              />
            )}
            {model.canRepeat && (
              <Button
                t18n="translation.repeat"
                variant="outline"
                onPress={model.repeat}
                testID="listening.result.repeat"
              />
            )}
            {model.next && (
              <Button
                t18n="reader.next"
                variant="outline"
                onPress={model.goNext}
                testID="listening.result.next"
              />
            )}
          </Block>
        )}
      </ScreenWrapper>
    </>
  );
}
