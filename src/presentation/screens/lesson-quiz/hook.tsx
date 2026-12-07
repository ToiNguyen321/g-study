import { useEffect, useRef, useState } from 'react';
import { useNavigation, usePreventRemove } from '@react-navigation/native';
import type { Answers, LessonDefinition } from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useAssessmentSession } from '@/presentation/features/learning/use-assessment-session';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** A quiz begins only after the foreground warning is accepted. Leaving voids this action, including submit races. */
export function useLessonQuiz(materialId: string) {
  const { lessons } = useLearning();
  const navigation = useNavigation();
  const { showPopup } = useOverlays();
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [score, setScore] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [started, setStarted] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  const actionId = useRef('');
  const clock = useAssessmentSession(() => {
    if (actionId.current)
      void lessons
        .invalidateQuiz(materialId, actionId.current)
        .catch(() => setError(true));
  });
  useEffect(() => {
    const token = ++generation.current;
    lessons
      .snapshot(materialId)
      .then(l => {
        if (token === generation.current) setLesson(l);
      })
      .catch(() => {
        if (token === generation.current) setError(true);
      });
    return () => {
      generation.current = token + 1;
    };
  }, [lessons, materialId]);
  usePreventRemove(clock.running || busy, ({ data }) => {
    if (busy) return;
    showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text t18n="learning.exitInvalidates" />
          <Button t18n="common.cancel" variant="outline" onPress={dismiss} />
          <Button
            t18n="learning.leaveAttempt"
            variant="destructive"
            onPress={() => {
              dismiss();
              clock.invalidate();
              navigation.dispatch(data.action);
            }}
          />
        </Block>
      ),
      { titleKey: 'learning.quizTitle' },
    );
  });
  function start() {
    if (pending.current) return;
    try {
      clock.begin();
      actionId.current = `quiz-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}`;
      setStarted(true);
      setAnswers({});
      setScore(null);
      setError(false);
    } catch {
      setError(true);
    }
  }
  async function commit() {
    const session = clock.session.current;
    if (pending.current || score !== null || !session?.isRunning()) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    const token = generation.current;
    try {
      const value = await lessons.submitQuiz(
        materialId,
        actionId.current,
        answers,
        session,
      );
      session.assertActive();
      clock.complete();
      if (token === generation.current) setScore(value);
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      pending.current = false;
      if (token === generation.current) setBusy(false);
    }
  }
  function submit() {
    if (!clock.session.current?.isRunning()) return;
    showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text t18n="learning.quizConfirm" />
          <Button t18n="common.cancel" variant="outline" onPress={dismiss} />
          <Button
            t18n="learning.submit"
            onPress={() => {
              dismiss();
              void commit();
            }}
          />
        </Block>
      ),
      { titleKey: 'learning.quizTitle' },
    );
  }
  return {
    lesson,
    answers,
    score,
    busy,
    error,
    started,
    start,
    submit,
    elapsedMs: clock.elapsedMs,
    invalidated: clock.invalidated,
    answer: (id: string, option: string) => {
      if (
        !pending.current &&
        score === null &&
        clock.session.current?.isRunning()
      )
        setAnswers(a => ({ ...a, [id]: option }));
    },
    back: navigation.goBack,
  };
}
