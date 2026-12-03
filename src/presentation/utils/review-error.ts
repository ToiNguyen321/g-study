import type { ReviewError } from '@/domain/entities/review/review';
import type { TranslationKey } from '@/locales/i18n';

const labels = {
  storage: 'review.error.storage',
  notFound: 'review.error.notFound',
  conflict: 'review.error.conflict',
  clock: 'review.error.clock',
  validation: 'review.error.validation',
} satisfies Record<ReviewError['code'], TranslationKey>;

export function reviewErrorKey(error: ReviewError): TranslationKey {
  return labels[error.code];
}
