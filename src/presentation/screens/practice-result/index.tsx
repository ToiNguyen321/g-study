import { OfflineTranslationPreview } from '@/presentation/features/offline-translation/preview';
import { useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import { isGeminiAvailable } from '@/app/feature-flags';
import type { TranslationAssessment } from '@/domain/entities/translation/translation';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { FeedbackCard } from '@/presentation/components/feedback-card';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';
import { TranslationSelfCheck } from '@/presentation/features/offline-language/translation-self-check';
import { useAttemptMistakes } from '@/presentation/hooks/use-attempt-mistakes';

import { dictationErrorKeys } from '@/presentation/utils/dictation-error';
import { mistakeErrorKey } from '@/presentation/utils/mistake-error';

import { DictationResultContent } from './components/dictation-result';
import { SpeakingResultContent } from './components/speaking-result';
import { usePracticeResultRoute } from './route-hook';
import { usePracticeResultViewModel } from './hook';
import { styles } from './styles';

const issueLabels = {
  grammar: 'translation.issue.grammar',
  vocabulary: 'translation.issue.vocabulary',
  translation: 'translation.issue.translation',
  spelling: 'translation.issue.spelling',
  listening: 'translation.issue.listening',
  pronunciation: 'translation.issue.pronunciation',
  fluency: 'translation.issue.fluency',
  other: 'translation.issue.other',
} satisfies Record<
  TranslationAssessment['output']['errors'][number]['type'],
  TranslationKey
>;

function Field({
  label,
  value,
  testID,
}: {
  label: TranslationKey;
  value: string;
  testID?: string;
}) {
  return (
    <Block gap="xs">
      <Text t18n={label} variant="label" />
      <Text testID={testID}>{value}</Text>
    </Block>
  );
}

function Assessment({
  appraisal,
  mistakes,
}: {
  appraisal: TranslationAssessment;
  mistakes: ReturnType<typeof useAttemptMistakes>;
}) {
  const { output } = appraisal;
  return (
    <Card testID="translation.assessment">
      <Block gap="md">
        <Text variant="caption" tone="secondary">
          {new Date(appraisal.createdAt).toLocaleString('vi-VN')}
        </Text>
        {output.score !== null && (
          <Field
            label="translation.estimatedScore"
            value={`${output.score}/100`}
            testID="translation.score"
          />
        )}
        <Field label="translation.summary" value={output.summary} />
        {output.correctedText && (
          <Field label="translation.corrected" value={output.correctedText} />
        )}
        {output.errors.map((issue, index) => (
          <FeedbackCard
            key={index}
            errorTypeKey={issueLabels[issue.type]}
            originalLabelKey="translation.issue.original"
            original={issue.original}
            correctionLabelKey="translation.issue.correction"
            correction={issue.correction}
            explanation={issue.explanation}
            saved={mistakes.isSaved(appraisal.id, index)}
            saving={mistakes.isSaving(appraisal.id, index)}
            disabled={mistakes.saving}
            onSave={() => mistakes.save(appraisal.id, index)}
            saveTestID={`translation.issue.save.${index}`}
          />
        ))}
        {output.suggestions.length > 0 && (
          <Block gap="xs">
            <Text t18n="translation.suggestions" variant="label" />
            {output.suggestions.map((value, index) => (
              <Text key={index}>{value}</Text>
            ))}
          </Block>
        )}
      </Block>
    </Card>
  );
}

export function PracticeResultScreen({
  route,
}: StaticScreenProps<{ attemptId: string }>) {
  const attemptId = route.params?.attemptId ?? '';
  return <PracticeResultRoute key={attemptId} attemptId={attemptId} />;
}

function PracticeResultRoute({ attemptId }: { attemptId: string }) {
  const model = usePracticeResultRoute(attemptId);
  if (model.kind?.kind === 'right') {
    return model.kind.value === 'speaking' ? (
      <SpeakingResultContent attemptId={attemptId} />
    ) : model.kind.value === 'dictation' ? (
      <DictationResultContent attemptId={attemptId} />
    ) : (
      <PracticeResultContent attemptId={attemptId} />
    );
  }
  return (
    <>
      <Header titleKey="listening.practiceResult" onBack={model.back} />
      <ScreenWrapper safeAreaEdges={['left', 'right', 'bottom']}>
        {model.kind === null ? (
          <Loading />
        ) : (
          <ErrorState
            titleKey={dictationErrorKeys[model.kind.error.code]}
            onRetry={model.retry}
          />
        )}
      </ScreenWrapper>
    </>
  );
}

function PracticeResultContent({ attemptId }: { attemptId: string }) {
  const model = usePracticeResultViewModel(attemptId);
  const mistakes = useAttemptMistakes(attemptId);
  const navigation = useNavigation();
  const hasErrors =
    model.result?.kind === 'right' &&
    model.result.value.assessments.some(item => item.output.errors.length > 0);
  return (
    <>
      <Header
        titleKey="translation.resultTitle"
        onBack={model.back}
        testID="translation.result.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="translation.result.root"
      >
        {model.result === null ? (
          <Loading />
        ) : model.result.kind === 'left' ? (
          <ErrorState
            titleKey={translationErrorKey(model.result.error)}
            onRetry={model.retry}
          />
        ) : (
          <Block gap="md">
            <Text
              t18n={
                model.direction === 'forward'
                  ? 'translation.forward'
                  : 'translation.reverse'
              }
              variant="caption"
              tone="secondary"
            />
            <Text t18n="translation.submitted" variant="label" />
            <Card>
              <Block gap="md">
                <Field
                  label="translation.prompt"
                  value={model.result.value.attempt.referenceText}
                  testID="translation.result.prompt"
                />
                <Field
                  label="translation.answer"
                  value={model.result.value.attempt.userAnswer}
                  testID="translation.result.answer"
                />
              </Block>
            </Card>
            <OfflineTranslationPreview
              key={model.result.value.attempt.id}
              input={{
                text: model.result.value.attempt.referenceText,
                sourceLanguage: model.result.value.attempt.sourceLanguage,
                targetLanguage: model.result.value.attempt.targetLanguage,
              }}
              testID="translation.result.reference"
            />
            <TranslationSelfCheck
              key={model.result.value.attempt.id}
              attempt={model.result.value.attempt}
            />
            {(isGeminiAvailable() ||
              model.result.value.assessments.length > 0) && (
              <Text t18n="translation.assessmentTitle" variant="sectionTitle" />
            )}
            {isGeminiAvailable() && (
              <>
                {model.result.value.assessments.length === 0 && (
                  <Text t18n="translation.ungraded" tone="secondary" />
                )}
                <Text
                  t18n="studyAi.sendAttempt"
                  tone="secondary"
                  variant="bodySmall"
                />
                <Button
                  t18n={
                    model.result.value.assessments.length
                      ? 'translation.regrade'
                      : model.error
                      ? 'translation.retryGrade'
                      : 'translation.grade'
                  }
                  onPress={model.grade}
                  loading={model.grading}
                  testID="translation.grade"
                />
                {model.error && (
                  <Text
                    t18n={translationErrorKey(model.error)}
                    tone="error"
                    accessibilityRole="alert"
                  />
                )}
              </>
            )}
            {mistakes.saveError && (
              <Text
                t18n={mistakeErrorKey(mistakes.saveError)}
                tone="error"
                accessibilityRole="alert"
              />
            )}
            {model.result.value.assessments.map(appraisal => (
              <Assessment
                key={appraisal.id}
                appraisal={appraisal}
                mistakes={mistakes}
              />
            ))}
            {hasErrors && (
              <Button
                t18n="mistakes.open"
                variant="outline"
                onPress={() => navigation.navigate('Mistakes')}
                testID="practice.mistakes.open"
              />
            )}
            <View style={styles.options}>
              {model.canRepeat && (
                <Button
                  variant="outline"
                  t18n="translation.repeat"
                  disabled={model.grading}
                  onPress={model.repeat}
                  testID="translation.result.repeat"
                />
              )}
              {model.next && (
                <Button
                  variant="outline"
                  t18n="reader.next"
                  disabled={model.grading}
                  onPress={model.goNext}
                  testID="translation.result.next"
                />
              )}
            </View>
          </Block>
        )}
      </ScreenWrapper>
    </>
  );
}
