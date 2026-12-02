import type { TranslationError } from '@/domain/repositories/translation-repository';
import type { TranslationKey } from '@/locales/i18n';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

const labels = {
  required: 'translation.required',
  tooLong: 'translation.tooLong',
  storage: 'translation.storage',
  notFound: 'translation.notFound',
  archived: 'reader.error.archived',
  stale: 'reader.error.stale',
  conflict: 'translation.conflict',
  missingTranslation: 'translation.missingReverse',
} satisfies Record<Exclude<TranslationError['code'], 'ai'>, TranslationKey>;

export function translationErrorKey(error: TranslationError): TranslationKey {
  return error.code === 'ai'
    ? studyAiErrorKey(error.reason)
    : labels[error.code];
}
