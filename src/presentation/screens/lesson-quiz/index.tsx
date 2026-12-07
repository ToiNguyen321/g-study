import type { StaticScreenProps } from '@react-navigation/native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { AssessmentClock } from '@/presentation/features/learning/assessment-clock';
import {
  AssessmentIntro,
  AssessmentWarning,
} from '@/presentation/features/learning/assessment-intro';
import { LearningQuestion } from '@/presentation/features/learning/question';
import { useLessonQuiz } from './hook';

/** Reading quiz keeps the same foreground-only rule as placement and reuses its instruction/option UI. */
export function LessonQuizScreen({
  route,
}: StaticScreenProps<{ materialId: string }>) {
  const m = useLessonQuiz(route.params.materialId);
  return (
    <>
      <Header
        titleKey="learning.quizTitle"
        onBack={m.back}
        rightAction={
          <AssessmentClock
            milliseconds={m.elapsedMs}
            testID="learning.quiz.timer"
          />
        }
      />
      <ScreenWrapper
        key={m.score === null ? 'attempt' : 'result'}
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="learning.quiz"
        footer={
          m.lesson && !m.started ? (
            <Button
              t18n="learning.startQuiz"
              onPress={m.start}
              testID="learning.quiz.start"
            />
          ) : m.lesson && m.started && !m.invalidated && m.score === null ? (
            <Button
              t18n="learning.quizSubmit"
              onPress={m.submit}
              loading={m.busy}
              testID="learning.quiz.submit"
            />
          ) : undefined
        }
      >
        <Block gap="xl">
          {!m.started && <AssessmentIntro kind="quiz" />}
          {m.invalidated && (
            <Block gap="lg">
              <AssessmentWarning />
              <Text
                t18n="learning.invalidated"
                tone="error"
                accessibilityRole="alert"
              />
              <Button
                t18n="learning.retake"
                onPress={m.start}
                disabled={m.busy}
              />
            </Block>
          )}
          {m.lesson && m.score !== null && (
            <Block gap="sm">
              <Text
                t18n="learning.quizResult"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text
                variant="display"
                accessibilityLiveRegion="polite"
                testID="learning.quiz.score"
              >{`${m.score}/${m.lesson.quiz.length}`}</Text>
            </Block>
          )}
          {m.error && (
            <Text
              t18n={m.lesson ? 'learning.error' : 'learning.quizUnavailable'}
              tone="error"
              accessibilityRole="alert"
            />
          )}
          {m.started &&
            !m.invalidated &&
            m.lesson?.quiz.map(q => (
              <LearningQuestion
                key={q.id}
                question={q}
                selected={m.answers[q.id]}
                onSelect={o => m.answer(q.id, o)}
                disabled={m.busy}
                submitted={m.score !== null}
              />
            ))}
          {m.started && !m.invalidated && m.score === null && (
            <AssessmentWarning compact />
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
