import type { SpeakingError } from '@/domain/entities/speaking/speaking';
import type { TranslationKey } from '@/locales/i18n';
import { studyAiErrorKey } from './study-ai-error';

const labels = {
  storage: 'recording.error.storage',
  stale: 'reader.error.stale',
  notFound: 'library.notFound',
  missing: 'recording.missing',
  conflict: 'recording.error.conflict',
  unsupported: 'speaking.shadowingUnavailable',
  invalidRecording: 'recording.error.invalid',
} satisfies Record<Exclude<SpeakingError['code'], 'ai'>, TranslationKey>;
export function speakingErrorKey(error: SpeakingError): TranslationKey {
  return error.code === 'ai'
    ? studyAiErrorKey(error.reason)
    : labels[error.code];
}
