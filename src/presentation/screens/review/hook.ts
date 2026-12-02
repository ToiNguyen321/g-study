import { StackActions, useNavigation } from '@react-navigation/native';
import { useEffect, useMemo, useState } from 'react';

import {
  reviewRatings,
  type ReviewCard,
  type ReviewDeckStats,
  type ReviewDecksSummary,
  type ReviewError,
  type ReviewRating,
} from '@/domain/entities/review/review';
import {
  cardActiveRecallHint,
  ebbinghausCurvePoints,
  ebbinghausRetention,
  ebbinghausStabilityDays,
  previewInterval,
} from '@/domain/use-cases/review/schedule';
import { useReview } from '@/presentation/hooks/use-review';

export type ReviewDeckScope =
  | { kind: 'all' }
  | { kind: 'material'; materialId: string }
  | { kind: 'topic'; tag: string };

export type ReviewScreenMode = 'study' | 'stats';

type IntervalPreview = ReturnType<typeof previewInterval>;

const emptyStats: ReviewDeckStats = {
  newCount: 0,
  learningCount: 0,
  reviewingCount: 0,
  dueCount: 0,
  masteredCount: 0,
  totalCount: 0,
  totalReviews: 0,
  againCount: 0,
  hardCount: 0,
  goodCount: 0,
  easyCount: 0,
  retentionRate: null,
  avgIntervalDays: 0,
  avgStabilityDays: 0,
  avgRetentionPercent: 100,
  atRiskCount: 0,
};

const emptyDecks: ReviewDecksSummary = {
  all: { dueCount: 0, totalCount: 0 },
  materials: [],
  topics: [],
};

function initialScope(materialId?: string, tag?: string): ReviewDeckScope {
  if (materialId?.trim()) {
    return { kind: 'material', materialId: materialId.trim() };
  }
  if (tag?.trim()) {
    return { kind: 'topic', tag: tag.trim() };
  }
  return { kind: 'all' };
}

export function useReviewViewModel(
  initialMaterialId?: string,
  initialTag?: string,
) {
  const review = useReview();
  const navigation = useNavigation();
  const [deckScope, setDeckScope] = useState<ReviewDeckScope>(() =>
    initialScope(initialMaterialId, initialTag),
  );
  const [deckChosen, setDeckChosen] = useState(
    Boolean(initialMaterialId?.trim() || initialTag?.trim()),
  );
  const [screenMode, setScreenMode] = useState<ReviewScreenMode>('study');
  const [decks, setDecks] = useState<ReviewDecksSummary>(emptyDecks);
  const [cards, setCards] = useState<ReviewCard[] | null>(null);
  const [stats, setStats] = useState<ReviewDeckStats>(emptyStats);
  const [index, setIndex] = useState(0);
  const [sessionInitialTotal, setSessionInitialTotal] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [showingFront, setShowingFront] = useState(true);
  const [hintVisible, setHintVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);
  const [sessionEnded, setSessionEnded] = useState(false);
  const [requeuedCardIds, setRequeuedCardIds] = useState<
    Record<string, boolean>
  >({});
  const [sessionRatings, setSessionRatings] = useState<
    Record<ReviewRating, number>
  >({
    again: 0,
    hard: 0,
    good: 0,
    easy: 0,
  });
  const [loadError, setLoadError] = useState<ReviewError | null>(null);
  const [rateError, setRateError] = useState<ReviewError | null>(null);
  const [request, setRequest] = useState(0);

  useEffect(() => {
    setDeckScope(initialScope(initialMaterialId, initialTag));
  }, [initialMaterialId, initialTag]);

  useEffect(() => {
    let active = true;
    review.decks().then(result => {
      if (!active) return;
      if (result.kind === 'right') {
        setDecks(result.value);
      }
    });
    return () => {
      active = false;
    };
  }, [review, request, completedCount, sessionRatings.again]);

  useEffect(() => {
    let active = true;
    setLoadError(null);
    const options =
      deckScope.kind === 'material'
        ? { materialId: deckScope.materialId }
        : deckScope.kind === 'topic'
        ? { tag: deckScope.tag }
        : undefined;
    review.dueQueue(options).then(result => {
      if (!active) return;
      if (result.kind === 'left') {
        setLoadError(result.error);
        setCards([]);
        setStats(emptyStats);
        setSessionInitialTotal(0);
        return;
      }
      setCards(result.value.cards);
      setStats(result.value.stats);
      setSessionInitialTotal(result.value.cards.length);
      setIndex(0);
      setRevealed(false);
      setShowingFront(true);
      setHintVisible(false);
      setCompletedCount(0);
      setSessionEnded(false);
      setRequeuedCardIds({});
      setSessionRatings({ again: 0, hard: 0, good: 0, easy: 0 });
      setRateError(null);
    });
    return () => {
      active = false;
    };
  }, [review, deckScope, request]);

  const currentCard = cards && index < cards.length ? cards[index] : null;
  const completed =
    sessionEnded ||
    (cards !== null && sessionInitialTotal > 0 && index >= cards.length);

  const selectedDeckLabel = useMemo(() => {
    if (deckScope.kind === 'material') {
      return (
        decks.materials.find(item => item.id === deckScope.materialId)?.title ??
        null
      );
    }
    if (deckScope.kind === 'topic') {
      return deckScope.tag;
    }
    return null;
  }, [deckScope, decks.materials]);

  const intervalPreviews = useMemo<Record<
    ReviewRating,
    IntervalPreview
  > | null>(() => {
    if (!currentCard) return null;
    const now = new Date();
    return reviewRatings.reduce((acc, rating) => {
      acc[rating] = previewInterval(currentCard, rating, now);
      return acc;
    }, {} as Record<ReviewRating, IntervalPreview>);
  }, [currentCard]);

  const currentCardRetentionPercent = useMemo(() => {
    if (!currentCard) return 100;
    return Math.round(ebbinghausRetention(currentCard, new Date()) * 100);
  }, [currentCard]);

  const currentCardStabilityDays = useMemo(() => {
    if (!currentCard) return 0;
    return ebbinghausStabilityDays(currentCard);
  }, [currentCard]);

  const currentHint = useMemo(() => {
    if (!currentCard) return '';
    return cardActiveRecallHint(currentCard);
  }, [currentCard]);

  const curvePoints = useMemo(
    () => ebbinghausCurvePoints(stats.avgStabilityDays),
    [stats.avgStabilityDays],
  );

  const sessionTotalRatings =
    sessionRatings.again +
    sessionRatings.hard +
    sessionRatings.good +
    sessionRatings.easy;
  const sessionSuccessCount =
    sessionRatings.hard + sessionRatings.good + sessionRatings.easy;
  const sessionAccuracyPercent =
    sessionTotalRatings > 0
      ? Math.round((sessionSuccessCount / sessionTotalRatings) * 100)
      : 100;

  async function rate(rating: ReviewRating) {
    if (!currentCard || saving || !revealed) return;
    setSaving(true);
    setRateError(null);
    const result = await review.rate({
      cardId: currentCard.id,
      revision: currentCard.revision,
      rating,
      actionId: `${currentCard.id}-${currentCard.revision}-${rating}-${index}-${request}`,
    });
    setSaving(false);
    if (result.kind === 'left') {
      setRateError(result.error);
      return;
    }

    setSessionRatings(prev => ({ ...prev, [rating]: prev[rating] + 1 }));

    if (rating === 'again') {
      // Active Recall: failed recall schedules +10m in DB and re-queues the card at the end of this session.
      const updatedCard = result.value.card;
      setRequeuedCardIds(prev => ({ ...prev, [updatedCard.id]: true }));
      setCards(prev => (prev ? [...prev, updatedCard] : [updatedCard]));
      setIndex(current => current + 1);
      setRevealed(false);
      setShowingFront(true);
      setHintVisible(false);
      return;
    }

    setCompletedCount(count => count + 1);
    setStats(current => ({
      ...current,
      dueCount: Math.max(0, current.dueCount - 1),
    }));
    setIndex(current => current + 1);
    setRevealed(false);
    setShowingFront(true);
    setHintVisible(false);
  }

  function applyScope(next: ReviewDeckScope) {
    setDeckChosen(true);
    if (
      next.kind === deckScope.kind &&
      ((next.kind === 'all' && deckScope.kind === 'all') ||
        (next.kind === 'material' &&
          deckScope.kind === 'material' &&
          next.materialId === deckScope.materialId) ||
        (next.kind === 'topic' &&
          deckScope.kind === 'topic' &&
          next.tag === deckScope.tag))
    ) {
      return;
    }
    setCards(null);
    setDeckScope(next);
  }

  return {
    loading: cards === null,
    cards: cards ?? [],
    currentCard,
    isCurrentRequeued: currentCard
      ? Boolean(requeuedCardIds[currentCard.id])
      : false,
    hasRequeuedCards: Object.keys(requeuedCardIds).length > 0,
    index,
    total: sessionInitialTotal,
    completed,
    completedCount,
    revealed,
    showingFront,
    hintVisible,
    currentHint,
    saving,
    loadError,
    rateError,
    stats,
    decks,
    deckScope,
    deckChosen,
    selectedDeckLabel,
    screenMode,
    setScreenMode,
    intervalPreviews,
    currentCardRetentionPercent,
    currentCardStabilityDays,
    curvePoints,
    sessionRatings,
    sessionTotalRatings,
    sessionAccuracyPercent,
    selectAllDecks: () => applyScope({ kind: 'all' }),
    selectMaterial: (materialId: string) =>
      applyScope({ kind: 'material', materialId }),
    selectTopic: (tag: string) => applyScope({ kind: 'topic', tag }),
    toggleHint: () => setHintVisible(current => !current),
    reveal: () => {
      setRevealed(true);
      setShowingFront(false);
    },
    flipCard: () => {
      if (!revealed) {
        setRevealed(true);
        setShowingFront(false);
        return;
      }
      setShowingFront(current => !current);
    },
    endSessionEarly: () => setSessionEnded(true),
    rate,
    retry: () => setRequest(current => current + 1),
    goBack: () => navigation.goBack(),
    finish: () =>
      navigation.dispatch(StackActions.popTo('Tabs', { screen: 'Home' })),
  };
}
