import type { DictationErrorCode } from '@/domain/entities/dictation/dictation';
import type { TranslationKey } from '@/locales/i18n';

export const dictationErrorKeys = {
  storage: 'listening.error.storage',
  notFound: 'listening.error.notFound',
  archived: 'reader.error.archived',
  stale: 'reader.error.stale',
  conflict: 'listening.error.conflict',
  tooLong: 'listening.error.tooLong',
  emptyReference: 'listening.error.emptyReference',
} satisfies Record<DictationErrorCode, TranslationKey>;
