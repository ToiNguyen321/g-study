import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { studyReminders } from '@/di/study-reminders';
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
import { translate } from '@/locales/i18n';

import { useCardFlip } from './components/card-flip';
import { useReviewActivity } from './use-review-activity';

export type ReviewDeckScope =
  | { kind: 'all' }
  | { kind: 'material'; materialId: string }
  | { kind: 'topic'; tag: string }
  | { kind: 'deck'; deckId: string };

export const reviewMotion = {
  exit: 170,
  enter: 190,
  progress: 240,
  perspective: 1100,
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
  deckId?: string,
): StudyConfig {
  return {
    materialId,
    tag: materialId || vocabularyId ? undefined : tag,
    vocabularyId,
    senseId,
    deckId,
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
  deckId?: string,
  showStatsInitially = false,
) {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const review = useReview();
  const repository = useStudy();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const [config, setConfig] = useState(() =>
    defaultConfig(materialId, tag, vocabularyId, senseId, deckId),
  );
  const [preview, setPreview] = useState<StudyPreview | null>(null);
  const [decks, setDecks] = useState(emptyDecks);
  const [stats, setStats] = useState<ReviewDeckStats | null>(null);
  const [state, setState] = useState<StudyState | null>(null);
  const [error, setError] = useState<ReviewError | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statsVisible, setStatsVisible] = useState(showStatsInitially);
  const cardFlip = useCardFlip();
  const { revealed, finish: finishFlip, reset: resetFlip } = cardFlip;
  const [hint, setHint] = useState(false);
  const [request, retry] = useState(0);
  const [reduced, setReduced] = useState(true);
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background' &&
      AppState.currentState !== 'inactive',
  );
  const mounted = useRef(false);
  const pending = useRef(false);
  const slide = useRef(new Animated.Value(0)).current;
  const lift = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const scale = useRef(new Animated.Value(1)).current;
  const deckScale = useRef(new Animated.Value(0.94)).current;
  const deckLift = useRef(new Animated.Value(10)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const allowMotion = useRef(false);
  const attempt = state?.current;
  useReviewActivity(
    state,
    focused,
    settings.uiLocale,
    `${profile.id}:${languageProfile.id}`,
  );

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
      slide.stopAnimation();
      lift.stopAnimation();
      fade.stopAnimation();
      scale.stopAnimation();
      deckScale.stopAnimation();
      deckLift.stopAnimation();
    };
  }, [slide, lift, fade, scale, deckScale, deckLift]);

  useEffect(() => {
    allowMotion.current = focused && foreground && !reduced;
    if (allowMotion.current) return;
    finishFlip();
    slide.stopAnimation();
    lift.stopAnimation();
    fade.stopAnimation();
    scale.stopAnimation();
    deckScale.stopAnimation();
    deckLift.stopAnimation();
  }, [
    finishFlip,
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
    Promise.all([review.decks(), review.dueQueue({ limit: 1, deckId })]).then(
      ([deckResult, statsResult]) => {
        if (!active) return;
        if (deckResult.kind === 'right') setDecks(deckResult.value);
        if (statsResult.kind === 'right') setStats(statsResult.value.stats);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [focused, request, review, deckId]);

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
    resetFlip();
    setHint(false);
  }, [resetFlip]);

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
      repository.refresh(id).then(result => {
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
    if (pending.current || !attempt) return;
    cardFlip.flip(allowMotion.current);
  }

  const deckScope: ReviewDeckScope = config.deckId
    ? { kind: 'deck', deckId: config.deckId }
    : config.materialId
    ? { kind: 'material', materialId: config.materialId }
    : config.tag
    ? { kind: 'topic', tag: config.tag }
    : { kind: 'all' };
  const currentScope = state?.session ?? config;
  const activeDeckId = currentScope.deckId;
  const [resolvedDeck, setResolvedDeck] = useState<{
    id: string;
    name: string;
  }>();
  useEffect(() => {
    if (!activeDeckId || !focused) return;
    let active = true;
    localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .get(activeDeckId)
      .then(result => {
        if (active && result.kind === 'right')
          setResolvedDeck(result.value ?? undefined);
      });
    return () => {
      active = false;
    };
  }, [activeDeckId, focused, profile.id, languageProfile.id]);

  const title = activeDeckId
    ? (resolvedDeck?.id === activeDeckId && resolvedDeck.name) ||
      translate('deck.title')
    : currentScope.materialId
    ? decks.materials.find(deck => deck.id === currentScope.materialId)?.title
    : decks.topics.find(topic => topic.id === currentScope.tag)?.title ??
      currentScope.tag;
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
    loading,
    saving,
    error,
    statsVisible,
    setStatsVisible,
    attempt,
    showingFront: cardFlip.showingFront,
    turning: cardFlip.turning,
    revealed,
    hint,
    setHint,
    flip,
    angle: cardFlip.angle,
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
      if (materialId || tag || vocabularyId || deckId) return;
      changeConfig({
        ...config,
        materialId: next.kind === 'material' ? next.materialId : undefined,
        tag: next.kind === 'topic' ? next.tag : undefined,
        deckId: next.kind === 'deck' ? next.deckId : undefined,
      });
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
    refresh: (id: string) => mutate(() => repository.refresh(id), showState),
    rate(rating: ReviewRating, distance: number) {
      if (
        !state ||
        !attempt ||
        (state.session.reveal === 'verified' && !revealed)
      )
        return;
      if (!pending.current) cardFlip.cancel();
      return mutate(
        () =>
          repository.rate(
            state.session.id,
            attempt.id,
            attempt.card.revision,
            rating,
            revealed,
          ),
        next => {
          // A committed rating may change due data. The reminder stays neutral, without stale counts.
          void studyReminders
            .reconcile(
              { ownerId: profile.id, languageProfileId: languageProfile.id },
              settings.uiLocale,
            )
            .catch(() => {
              // The service retains the error/intent for reminder settings; a committed rating remains successful.
            });
          return transition(
            next,
            rating === 'again' || rating === 'hard' ? -1 : 1,
            distance,
          );
        },
      );
    },
    undo(distance: number) {
      if (!state) return;
      if (!pending.current && state.undoAvailable) cardFlip.cancel();
      return mutate(
        () => repository.undo(state.session.id),
        next => transition(next, -1, distance, true),
      );
    },
    showResult() {
      if (!state || state.session.status !== 'active') return;
      return mutate(
        () => repository.finish(state.session.id),
        () => {
          // Keep the final counts from the live snapshot before the queue is pruned.
          showState({
            ...state,
            session: { ...state.session, status: 'ended', currentItemId: null },
            current: null,
            waitingUntil: null,
            waitingCount: 0,
            undoAvailable: false,
          });
        },
      );
    },
    finishAndExit(exit: () => void) {
      if (pending.current) return;
      if (!state || state.session.status === 'ended') {
        exit();
        return;
      }
      return mutate(
        () => repository.finish(state.session.id),
        () => {
          setState(null);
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
        deckId: deck,
        direction,
        reveal,
        id,
        status,
      } = state.session;
      return mutate(async () => {
        if (status !== 'ended') {
          const ended = await repository.finish(id);
          if (ended.kind === 'left') return ended;
        }
        return repository.start(
          {
            materialId: source,
            tag: topic,
            vocabularyId: word,
            senseId: sense,
            deckId: deck,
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
