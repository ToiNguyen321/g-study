import { useCallback, useRef, useState } from 'react';
import {
  useFocusEffect,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import type { PlacementAttempt } from '@/domain/learning/content';
import { bundledPlacement } from '@/data/repositories/learning/catalog';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useAssessmentSession } from '@/presentation/features/learning/use-assessment-session';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';

/** Foreground-only placement: leaving cancels scoring; submitted results change level only on confirmation. */
export function usePlacement() {
  const { placement } = useLearning();
  const navigation = useNavigation();
  const { showPopup } = useOverlays();
  const [attempt, setAttempt] = useState<PlacementAttempt | null>(null);
  const attemptRef = useRef<PlacementAttempt | null>(null);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState(false);
  const [history, setHistory] = useState<PlacementAttempt[]>([]);
  const pending = useRef(false);
  const generation = useRef(0);
  const [revision, refresh] = useState(0);
  // A retry invalidates reads from the previous render before focus-effect cleanup runs.
  const latestRevision = useRef(revision);
  latestRevision.current = revision;
  const clock = useAssessmentSession(elapsedMs => {
    const active = attemptRef.current;
    if (active && !active.submittedAt) {
      void placement
        .invalidate(active.id, elapsedMs)
        .catch(() => setError(true));
    }
  });
  function update(next: PlacementAttempt) {
    attemptRef.current = next;
    setAttempt(next);
  }
  useFocusEffect(
    useCallback(() => {
      const token = ++generation.current;
      setLoaded(false);
      setError(false);
      placement
        .history()
        .then(past => {
          if (
            token !== generation.current ||
            revision !== latestRevision.current
          )
            return;
          setHistory(past);
          setLoaded(true);
        })
        .catch(() => {
          if (
            token === generation.current &&
            revision === latestRevision.current
          ) {
            setError(true);
            setLoaded(true);
          }
        });
      bundledPlacement()
        .then(definition => {
          if (
            token === generation.current &&
            revision === latestRevision.current
          )
            setAvailable(!!definition);
        })
        .catch(() => {
          if (
            token === generation.current &&
            revision === latestRevision.current
          )
            setError(true);
        });
      return () => {
        generation.current++;
      };
    }, [placement, revision]),
  );
  async function run(action: (current: () => boolean) => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    const token = generation.current;
    const current = () => token === generation.current;
    try {
      await action(current);
    } catch {
      if (current()) setError(true);
    } finally {
      pending.current = false;
      if (current()) setBusy(false);
    }
  }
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
      { titleKey: 'learning.testTitle' },
    );
  });
  async function start() {
    await run(async current => {
      const session = clock.begin();
      const definition = await bundledPlacement();
      if (!definition) {
        clock.invalidate();
        throw new Error('unavailable');
      }
      const next = await placement.start(definition);
      if (!session.isRunning() || !current()) {
        await placement.invalidate(next.id, session.elapsedMs());
        return;
      }
      update(next);
      setIndex(0);
    });
  }
  function submit() {
    if (!attempt || !clock.session.current?.isRunning() || pending.current)
      return;
    showPopup(
      ({ dismiss }) => (
        <Block gap="md">
          <Text t18n="learning.submitConfirm" />
          <Button t18n="common.cancel" variant="outline" onPress={dismiss} />
          <Button
            t18n="learning.submit"
            onPress={() => {
              dismiss();
              void run(async current => {
                const session = clock.session.current;
                if (!session) return;
                const next = await placement.submit(attempt.id, session);
                session.assertActive();
                clock.complete();
                if (current()) update(next);
              });
            }}
          />
        </Block>
      ),
      { titleKey: 'learning.testTitle' },
    );
  }
  return {
    attempt,
    index,
    setIndex,
    busy,
    error,
    loaded,
    history,
    available,
    elapsedMs: attempt?.submittedAt ? attempt.elapsedMs ?? 0 : clock.elapsedMs,
    invalidated: attempt?.submittedAt
      ? !!attempt.invalidatedAt
      : clock.invalidated || !!attempt?.invalidatedAt,
    running: clock.running,
    back: navigation.goBack,
    retry: () => refresh(v => v + 1),
    start,
    submit,
    answer: (optionId: string) =>
      run(async current => {
        if (
          !attempt ||
          attempt.submittedAt ||
          !clock.session.current?.isRunning()
        )
          return;
        const q = attempt.definition.questions[index];
        const next = await placement.save(attempt.id, {
          ...attempt.answers,
          [q.id]: optionId,
        });
        if (current() && clock.session.current?.isRunning()) update(next);
      }),
    accept: () =>
      run(async current => {
        if (!attempt?.result || attempt.invalidatedAt) return;
        await placement.selectLevel(attempt.result.recommendation, attempt.id);
        if (current()) navigation.goBack();
      }),
    selfSelect: () => navigation.navigate('LearningLevel'),
    viewHistory: (past: PlacementAttempt) => {
      if (!clock.running) {
        update(past);
        setIndex(0);
      }
    },
  };
}
