import type { ResultState } from '@/core/result-state';
import type { VocabularyType } from '@/domain/entities/vocabulary/vocabulary';

export const reviewRatings = ['again', 'hard', 'good', 'easy'] as const;
export type ReviewRating = (typeof reviewRatings)[number];
export type ReviewDirection = 'targetToExplanation' | 'explanationToTarget';

export type ReviewCard = {
  id: string;
  vocabularyId: string;
  senseId: string;
  direction: ReviewDirection;
  dueAt: string;
  intervalDays: number;
  repetitions: number;
  lapses: number;
  lastReviewedAt: string | null;
  revision: number;
  surfaceForm: string;
  type: VocabularyType;
  phonetic?: string;
  partOfSpeech?: string;
  personalNote: string;
  meaning: string;
  definition: string;
  example: string;
  exampleTranslation: string;
};

export type ReviewDeckStats = {
  newCount: number;
  learningCount: number;
  reviewingCount: number;
  dueCount: number;
  masteredCount: number;
  totalCount: number;
  totalReviews: number;
  againCount: number;
  hardCount: number;
  goodCount: number;
  easyCount: number;
  retentionRate: number | null;
  avgIntervalDays: number;
  avgStabilityDays: number;
  avgRetentionPercent: number;
  atRiskCount: number;
};

export type ReviewQueueOptions = {
  deckId?: string;
  limit?: number;
  materialId?: string;
  tag?: string;
};

export type ReviewDeckItem = {
  id: string;
  title: string;
  dueCount: number;
  totalCount: number;
};

export type ReviewDecksSummary = {
  all: { dueCount: number; totalCount: number };
  materials: ReviewDeckItem[];
  topics: ReviewDeckItem[];
};

export type ReviewQueue = {
  cards: ReviewCard[];
  dailyGoal: number;
  dueTotal: number;
  stats: ReviewDeckStats;
};

export type ReviewLog = {
  id: string;
  cardId: string;
  actionId: string;
  rating: ReviewRating;
  reviewedAt: string;
  previousDueAt: string;
  nextDueAt: string;
  intervalDays: number;
};

export type ReviewOutcome = {
  card: ReviewCard;
  log: ReviewLog;
};

export type ReviewErrorCode =
  | 'storage'
  | 'notFound'
  | 'conflict'
  | 'clock'
  | 'validation';
export type ReviewError = { code: ReviewErrorCode };
export type ReviewResult<T> = ResultState<T, ReviewError>;

export function reviewFailure(code: ReviewErrorCode) {
  return { kind: 'left', error: { code } } as const;
}
