import type { StaticScreenProps } from '@react-navigation/native';
import { View } from 'react-native';

import type { TranslationAssessment } from '@/domain/entities/translation/translation';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';

import { dictationErrorKeys } from '@/presentation/utils/dictation-error';

import { DictationResultContent } from './components/dictation-result';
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

function Assessment({ appraisal }: { appraisal: TranslationAssessment }) {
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
          <Block key={index} gap="xs">
            <Text t18n={issueLabels[issue.type]} variant="label" />
            <Field label="translation.issue.original" value={issue.original} />
            <Field
              label="translation.issue.correction"
              value={issue.correction}
            />
            <Text>{issue.explanation}</Text>
          </Block>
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
    return model.kind.value === 'dictation' ? (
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
            <Text t18n="translation.assessmentTitle" variant="sectionTitle" />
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
            {model.result.value.assessments.map(appraisal => (
              <Assessment key={appraisal.id} appraisal={appraisal} />
            ))}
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
