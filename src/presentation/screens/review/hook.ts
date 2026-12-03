import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing } from 'react-native';

import type {
  ReviewDecksSummary,
  ReviewDeckStats,
  ReviewError,
  ReviewRating,
  ReviewResult,
} from '@/domain/entities/review/review';
import type {
  StudyConfig,
  StudyPreview,
  StudyState,
} from '@/domain/entities/review/study';
import {
  cardActiveRecallHint,
  ebbinghausCurvePoints,
} from '@/domain/use-cases/review/schedule';
import { useReview, useStudy } from '@/presentation/hooks/use-review';

export type ReviewDeckScope =
  | { kind: 'all' }
  | { kind: 'material'; materialId: string }
  | { kind: 'topic'; tag: string };

export const reviewMotion = {
  flipHalf: 115,
  exit: 170,
  enter: 190,
  progress: 240,
  perspective: 1100,
  edge: 90,
  tilt: 8,
} as const;
const emptyDecks: ReviewDecksSummary = {
  all: { dueCount: 0, totalCount: 0 },
  materials: [],
  topics: [],
};

function defaultConfig(
  materialId?: string,
  tag?: string,
  vocabularyId?: string,
  senseId?: string,
): StudyConfig {
  return {
    materialId,
    tag: materialId || vocabularyId ? undefined : tag,
    vocabularyId,
    senseId,
    mode: materialId || vocabularyId ? 'practice' : 'scheduled',
    reveal: 'quick',
    direction: 'targetToExplanation',
    filter: materialId || vocabularyId ? 'all' : 'due_and_new',
    limit: null,
  };
}

export function useReviewViewModel(
  materialId?: string,
  tag?: string,
  vocabularyId?: string,
  senseId?: string,
) {
  const review = useReview();
  const repository = useStudy();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const [config, setConfig] = useState(() =>
    defaultConfig(materialId, tag, vocabularyId, senseId),
  );
  const [preview, setPreview] = useState<StudyPreview | null>(null);
  const [decks, setDecks] = useState(emptyDecks);
  const [stats, setStats] = useState<ReviewDeckStats | null>(null);
  const [state, setState] = useState<StudyState | null>(null);
  const [unfinished, setUnfinished] = useState<StudyState | null>(null);
  const [error, setError] = useState<ReviewError | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statsVisible, setStatsVisible] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [showingFront, setShowingFront] = useState(true);
  const [hint, setHint] = useState(false);
  const [request, retry] = useState(0);
  const [reduced, setReduced] = useState(true);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const mounted = useRef(false);
  const pending = useRef(false);
  const flipping = useRef(false);
  const angle = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const deckScale = useRef(new Animated.Value(0.94)).current;
  const deckLift = useRef(new Animated.Value(10)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const allowMotion = useRef(false);
  const attempt = state?.current;

  useEffect(() => {
    mounted.current = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted.current) setReduced(value);
    });
    const listener = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      setReduced,
    );
    const appListener = AppState.addEventListener('change', value =>
      setForeground(value === 'active'),
    );
    return () => {
      mounted.current = false;
      listener.remove();
      appListener.remove();
      angle.stopAnimation();
      slide.stopAnimation();
      lift.stopAnimation();
      fade.stopAnimation();
      scale.stopAnimation();
      deckScale.stopAnimation();
      deckLift.stopAnimation();
    };
  }, [angle, slide, lift, fade, scale, deckScale, deckLift]);

  useEffect(() => {
    allowMotion.current = focused && foreground && !reduced;
    if (allowMotion.current) return;
    angle.stopAnimation();
    angle.setValue(0);
    slide.stopAnimation();
    lift.stopAnimation();
    fade.stopAnimation();
    scale.stopAnimation();
    deckScale.stopAnimation();
    deckLift.stopAnimation();
  }, [
    angle,
    deckLift,
    deckScale,
    fade,
    focused,
    foreground,
    lift,
    reduced,
    scale,
    slide,
  ]);

  const percentage = state?.totals ? (100 * state.reviewed) / state.totals : 0;
  useEffect(() => {
    if (reduced) {
      progress.setValue(percentage);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: percentage,
      duration: reviewMotion.progress,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [percentage, progress, reduced]);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    Promise.all([
      review.decks(),
      repository.current(),
      review.dueQueue({ limit: 1 }),
    ]).then(([deckResult, sessionResult, statsResult]) => {
      if (!active) return;
      if (deckResult.kind === 'right') setDecks(deckResult.value);
      if (sessionResult.kind === 'right') setUnfinished(sessionResult.value);
      else setError(sessionResult.error);
      if (statsResult.kind === 'right') setStats(statsResult.value.stats);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [focused, request, review, repository]);

  useEffect(() => {
    if (!focused) return;
    let active = true;
    setPreview(null);
    repository.preview(config).then(result => {
      if (!active) return;
      if (result.kind === 'right') setPreview(result.value);
      else setError(result.error);
    });
    return () => {
      active = false;
    };
  }, [config, focused, repository, request]);

  const resetCard = useCallback(() => {
    angle.stopAnimation();
    angle.setValue(0);
    flipping.current = false;
    setRevealed(false);
    setShowingFront(true);
    setHint(false);
  }, [angle]);

  useEffect(() => {
    if (
      !focused ||
      !foreground ||
      !state?.waitingUntil ||
      state.current ||
      state.session.status !== 'active'
    )
      return;
    const id = state.session.id;
    const delay = Math.max(0, Date.parse(state.waitingUntil) - Date.now());
    const timer = setTimeout(() => {
      if (pending.current) return;
      repository.resume(id).then(result => {
        if (!mounted.current || pending.current) return;
        if (result.kind === 'right') {
          resetCard();
          setState(result.value);
        } else setError(result.error);
      });
    }, Math.min(delay + 50, 60_000));
    return () => clearTimeout(timer);
  }, [focused, foreground, repository, resetCard, state]);

  function changeConfig(next: StudyConfig) {
    setError(null);
    setConfig(next);
  }

  async function mutate<T>(
    operation: () => Promise<ReviewResult<T>>,
    onSuccess: (value: T) => Promise<void> | void,
  ) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await operation();
      if (!mounted.current) return;
      if (result.kind === 'left') {
        setSaving(false);
        setError(result.error);
      } else {
        setSaving(false);
        await onSuccess(result.value);
      }
    } finally {
      pending.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  function showState(next: StudyState) {
    resetCard();
    setState(next);
    setUnfinished(next.session.status === 'ended' ? null : next);
  }

  function timing(
    value: Animated.Value,
    toValue: number,
    duration: number,
    easing = Easing.inOut(Easing.cubic),
  ) {
    return Animated.timing(value, {
      toValue,
      duration,
      easing,
      useNativeDriver: true,
    });
  }

  function settleSpring(value: Animated.Value, toValue: number) {
    return Animated.spring(value, {
      toValue,
      tension: 240,
      friction: 22,
      useNativeDriver: true,
    });
  }

  async function transition(
    next: StudyState,
    direction: number,
    distance: number,
    isUndo = false,
  ) {
    // The transaction already moved the durable cursor. Motion only transitions the committed snapshot.
    if (!allowMotion.current) {
      showState(next);
      return;
    }
    await new Promise<void>(resolve => {
      if (isUndo) {
        Animated.parallel([
          timing(
            slide,
            distance * 0.35,
            reviewMotion.exit,
            Easing.out(Easing.cubic),
          ),
          timing(fade, 0, reviewMotion.exit, Easing.out(Easing.cubic)),
        ]).start(() => resolve());
      } else {
        Animated.parallel([
          timing(
            slide,
            distance * 1.05 * direction,
            reviewMotion.exit,
            Easing.out(Easing.cubic),
          ),
          timing(lift, -8, reviewMotion.exit, Easing.out(Easing.cubic)),
          timing(fade, 0.15, reviewMotion.exit, Easing.in(Easing.cubic)),
          timing(deckScale, 1, reviewMotion.exit, Easing.out(Easing.cubic)),
          timing(deckLift, 0, reviewMotion.exit, Easing.out(Easing.cubic)),
        ]).start(() => resolve());
      }
    });
    if (!mounted.current) return;
    showState(next);
    deckScale.setValue(0.94);
    deckLift.setValue(10);
    if (!allowMotion.current) {
      slide.setValue(0);
      lift.setValue(0);
      fade.setValue(1);
      scale.setValue(1);
      return;
    }
    if (isUndo) {
      slide.setValue(-distance * 0.35);
      lift.setValue(0);
      scale.setValue(0.96);
      fade.setValue(0.5);
      Animated.parallel([
        settleSpring(slide, 0),
        settleSpring(scale, 1),
        timing(fade, 1, reviewMotion.enter, Easing.out(Easing.cubic)),
      ]).start();
    } else {
      slide.setValue(0);
      lift.setValue(6);
      scale.setValue(0.96);
      fade.setValue(0.85);
      Animated.parallel([
        settleSpring(lift, 0),
        settleSpring(scale, 1),
        timing(fade, 1, reviewMotion.enter, Easing.out(Easing.cubic)),
      ]).start();
    }
  }

  function flip() {
    if (pending.current || flipping.current || !attempt) return;
    const showBack = showingFront;
    function apply() {
      setShowingFront(!showBack);
      if (showBack) setRevealed(true);
    }
    if (!allowMotion.current) {
      apply();
      return;
    }
    flipping.current = true;
    const edge = showBack ? reviewMotion.edge : -reviewMotion.edge;
    Animated.parallel([
      timing(angle, edge, reviewMotion.flipHalf, Easing.in(Easing.cubic)),
      timing(scale, 0.96, reviewMotion.flipHalf, Easing.in(Easing.cubic)),
    ]).start(({ finished }) => {
      if (!finished || !mounted.current) {
        flipping.current = false;
        scale.setValue(1);
        return;
      }
      apply();
      angle.setValue(-edge);
      Animated.parallel([
        timing(angle, 0, reviewMotion.flipHalf, Easing.out(Easing.cubic)),
        timing(scale, 1, reviewMotion.flipHalf, Easing.out(Easing.cubic)),
      ]).start(() => {
        flipping.current = false;
      });
    });
  }

  const deckScope: ReviewDeckScope = config.materialId
    ? { kind: 'material', materialId: config.materialId }
    : config.tag
    ? { kind: 'topic', tag: config.tag }
    : { kind: 'all' };
  const currentScope = state?.session ?? config;
  const title = currentScope.materialId
    ? decks.materials.find(deck => deck.id === currentScope.materialId)?.title
    : currentScope.tag;
  const currentCard = attempt?.card;
  const curvePoints = useMemo(
    () => ebbinghausCurvePoints(stats?.avgStabilityDays ?? 0),
    [stats],
  );

  return {
    config,
    preview,
    decks,
    deckScope,
    title,
    stats,
    curvePoints,
    state,
    unfinished,
    loading,
    saving,
    error,
    statsVisible,
    setStatsVisible,
    attempt,
    showingFront,
    revealed,
    hint,
    setHint,
    flip,
    angle,
    slide,
    lift,
    fade,
    scale,
    deckScale,
    deckLift,
    progress,
    intervalPreviews: attempt?.intervalPreviews ?? null,
    currentHint: currentCard
      ? currentCard.direction === 'explanationToTarget'
        ? Array.from(currentCard.surfaceForm)[0] ?? ''
        : cardActiveRecallHint(currentCard)
      : '',
    changeConfig,
    selectScope(next: ReviewDeckScope) {
      if (materialId || vocabularyId) return;
      changeConfig(
        defaultConfig(
          next.kind === 'material' ? next.materialId : undefined,
          next.kind === 'topic' ? next.tag : undefined,
        ),
      );
    },
    start: () => mutate(() => repository.start(config), showState),
    startPractice() {
      const next: StudyConfig = {
        ...config,
        mode: 'practice',
        filter: 'all',
      };
      setConfig(next);
      return mutate(() => repository.start(next), showState);
    },
    resume: (id: string) => mutate(() => repository.resume(id), showState),
    rate(rating: ReviewRating, distance: number) {
      if (
        !state ||
        !attempt ||
        (state.session.reveal === 'verified' && !revealed)
      )
        return;
      if (!pending.current) {
        angle.stopAnimation();
        angle.setValue(0);
      }
      return mutate(
        () =>
          repository.rate(
            state.session.id,
            attempt.id,
            attempt.card.revision,
            rating,
            revealed,
          ),
        next =>
          transition(
            next,
            rating === 'again' || rating === 'hard' ? -1 : 1,
            distance,
          ),
      );
    },
    undo(distance: number) {
      if (!state) return;
      return mutate(
        () => repository.undo(state.session.id),
        next => transition(next, -1, distance, true),
      );
    },
    end(id: string, showResult = true) {
      return mutate(
        () => repository.end(id),
        next => {
          if (showResult) showState(next);
          else setUnfinished(null);
        },
      );
    },
    pauseAndExit(exit: () => void) {
      const id = state?.session.id;
      if (!id || state.session.status === 'ended') {
        exit();
        return;
      }
      return mutate(() => repository.pause(id), exit);
    },
    finishAndExit(exit: () => void = navigation.goBack) {
      const id = state?.session.id;
      if (!id || state.session.status === 'ended') {
        exit();
        return;
      }
      return mutate(
        () => repository.end(id),
        next => {
          showState(next);
          exit();
        },
      );
    },
    practiceForgotten() {
      if (!state || !state.forgotten || state.current || state.waitingUntil)
        return;
      const {
        materialId: source,
        tag: topic,
        vocabularyId: word,
        senseId: sense,
        direction,
        reveal,
        id,
        status,
      } = state.session;
      return mutate(async () => {
        if (status !== 'ended') {
          const ended = await repository.end(id);
          if (ended.kind === 'left') return ended;
        }
        return repository.start(
          {
            materialId: source,
            tag: topic,
            vocabularyId: word,
            senseId: sense,
            mode: 'practice',
            direction,
            reveal,
            filter: 'all',
            limit: null,
          },
          id,
        );
      }, showState);
    },
    retry: () => {
      setError(null);
      retry(value => value + 1);
    },
    goBack: navigation.goBack,
  };
}
