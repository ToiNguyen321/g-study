import type {
  ReviewDecksSummary,
  ReviewLog,
  ReviewOutcome,
  ReviewQueue,
  ReviewQueueOptions,
  ReviewRating,
  ReviewResult,
} from '@/domain/entities/review/review';

export type RateReviewInput = {
  cardId: string;
  revision: number;
  rating: ReviewRating;
  actionId: string;
};

export interface ReviewRepository {
  dueQueue(
    options?: number | ReviewQueueOptions,
  ): Promise<ReviewResult<ReviewQueue>>;
  decks(): Promise<ReviewResult<ReviewDecksSummary>>;
  rate(input: RateReviewInput): Promise<ReviewResult<ReviewOutcome>>;
  logs(cardId: string): Promise<ReviewResult<ReviewLog[]>>;
}
