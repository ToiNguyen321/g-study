import type {
  ReviewCard,
  ReviewDirection,
  ReviewRating,
  ReviewResult,
} from './review';

export const studyFilters = [
  'all',
  'due',
  'new',
  'difficult',
  'due_and_new',
] as const;
export type StudyFilter = (typeof studyFilters)[number];
export type StudyScope = {
  deckId?: string;
  materialId?: string;
  tag?: string;
  vocabularyId?: string;
  senseId?: string;
};
export type StudyConfig = StudyScope & {
  mode: 'scheduled' | 'practice';
  reveal: 'quick' | 'verified';
  direction: ReviewDirection;
  filter: StudyFilter;
  limit: number | null;
  shuffle?: boolean;
};
export type StudySession = StudyConfig & {
  id: string;
  contentVersion: number | null;
  /** Paused is kept for sessions written by older versions. */
  status: 'active' | 'paused' | 'ended';
  currentItemId: string | null;
  shuffleSeed: string | null;
};
export type ReviewIntervalPreviews = Record<
  ReviewRating,
  { unit: 'minutes' | 'days'; count: number }
>;
export type StudyAttempt = {
  id: string;
  card: ReviewCard;
  context: string | null;
  requeued: boolean;
  /** Scheduled rating intervals at the attempt snapshot. Practice has no interval. */
  intervalPreviews: ReviewIntervalPreviews | null;
};
export type StudyState = {
  session: StudySession;
  current: StudyAttempt | null;
  waitingUntil: string | null;
  waitingCount: number;
  totals: number;
  reviewed: number;
  skipped: number;
  ratings: Record<ReviewRating, number>;
  forgotten: number;
  undoAvailable: boolean;
};
export type StudyPreview = {
  eligible: number;
  /** Cards matching the session options before quota and size limits. */
  matching: number;
  /** Due and new cards in the selected source and direction before filtering. */
  dueOrNew: number;
  words: number;
  senses: number;
  missing: number;
  budget: number;
  entries: {
    id: string;
    vocabularyId: string;
    term: string;
    meaning: string | null;
  }[];
};
export interface StudyRepository {
  wordSchedule(
    vocabularyId: string,
  ): Promise<ReviewResult<WordReviewSchedule[]>>;
  suspendWord(
    vocabularyId: string,
    direction: ReviewDirection,
    suspended: boolean,
  ): Promise<ReviewResult<void>>;
  preview(config: StudyConfig): Promise<ReviewResult<StudyPreview>>;
  start(
    config: StudyConfig,
    againFrom?: string,
  ): Promise<ReviewResult<StudyState>>;
  refresh(id: string): Promise<ReviewResult<StudyState>>;
  /** Close the active run without loading its queue or result. */
  finish(id: string): Promise<ReviewResult<void>>;
  rate(
    id: string,
    attemptId: string,
    revision: number,
    rating: ReviewRating,
    revealed: boolean,
  ): Promise<ReviewResult<StudyState>>;
  undo(id: string): Promise<ReviewResult<StudyState>>;
}

export type WordReviewSchedule = {
  direction: ReviewDirection;
  active: number;
  suspended: number;
  nextDue: string | null;
};
