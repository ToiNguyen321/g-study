import { reviewFailure, reviewRatings } from '@/domain/entities/review/review';
import type { ReviewQueueOptions } from '@/domain/entities/review/review';
import type {
  RateReviewInput,
  ReviewRepository,
} from '@/domain/repositories/review-repository';

/** Coordinates fixed-queue SRS review sessions and idempotent card rating. */
export function createReview(repository: ReviewRepository) {
  return {
    dueQueue(options?: number | ReviewQueueOptions) {
      const normalized: ReviewQueueOptions =
        typeof options === 'number' ? { limit: options } : options ?? {};
      const { limit, materialId, tag, deckId } = normalized;
      if (
        limit !== undefined &&
        (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      ) {
        return Promise.resolve(reviewFailure('validation'));
      }
      if (materialId !== undefined && !materialId.trim()) {
        return Promise.resolve(reviewFailure('validation'));
      }
      if (tag !== undefined && !tag.trim()) {
        return Promise.resolve(reviewFailure('validation'));
      }
      if (
        [materialId, tag, deckId].filter(Boolean).length > 1 ||
        (deckId !== undefined && !deckId.trim())
      ) {
        return Promise.resolve(reviewFailure('validation'));
      }
      return repository.dueQueue({
        limit,
        materialId: materialId?.trim(),
        tag: tag?.trim(),
        deckId: deckId?.trim(),
      });
    },
    decks() {
      return repository.decks();
    },
    rate(input: RateReviewInput) {
      if (
        !input.cardId.trim() ||
        !input.actionId.trim() ||
        !Number.isSafeInteger(input.revision) ||
        input.revision < 1 ||
        !reviewRatings.includes(input.rating)
      ) {
        return Promise.resolve(reviewFailure('validation'));
      }
      return repository.rate(input);
    },
    logs(cardId: string) {
      if (!cardId.trim()) {
        return Promise.resolve(reviewFailure('validation'));
      }
      return repository.logs(cardId);
    },
  };
}
