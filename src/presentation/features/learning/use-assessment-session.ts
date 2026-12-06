import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { createAssessmentSession } from '@/domain/learning/assessment-session';
import type { AssessmentSession } from '@/domain/learning/assessment-session';

/** Shared placement/quiz lifecycle. OS navigation cannot be blocked; any loss of active state voids the attempt. */
export function useAssessmentSession(
  onInvalidated: (elapsedMs: number) => void,
) {
  const focused = useIsFocused();
  const session = useRef<AssessmentSession | null>(null);
  const callback = useRef(onInvalidated);
  callback.current = onInvalidated;
  const [elapsedMs, setElapsedMs] = useState(0);
  const [invalidated, setInvalidated] = useState(false);
  const [running, setRunning] = useState(false);
  const invalidate = useCallback(() => {
    if (!session.current?.isRunning()) return;
    session.current.invalidate();
    setElapsedMs(session.current.elapsedMs());
    setInvalidated(true);
    setRunning(false);
    callback.current(session.current.elapsedMs());
  }, []);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') invalidate();
    });
    return () => {
      subscription.remove();
      invalidate();
    };
  }, [invalidate]);
  useEffect(() => {
    if (!focused) invalidate();
  }, [focused, invalidate]);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (session.current) setElapsedMs(session.current.elapsedMs());
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
  const begin = () => {
    if (AppState.currentState !== 'active' || !focused)
      throw new Error('assessmentNotActive');
    session.current = createAssessmentSession();
    setElapsedMs(0);
    setInvalidated(false);
    setRunning(true);
    return session.current;
  };
  const complete = () => {
    session.current?.complete();
    setElapsedMs(session.current?.elapsedMs() ?? 0);
    setRunning(false);
  };
  return {
    session,
    begin,
    complete,
    invalidate,
    elapsedMs,
    invalidated,
    running,
  };
}
