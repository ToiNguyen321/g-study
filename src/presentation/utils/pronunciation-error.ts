import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import type { TranslationKey } from '@/locales/i18n';

const errors = {
  unsupported: 'pronunciation.error.unsupported',
  modelMissing: 'pronunciation.error.modelMissing',
  packPreparing: 'pronunciation.error.packPreparing',
  unsupportedText: 'pronunciation.error.unsupportedText',
  insufficientAudio: 'pronunciation.error.insufficientAudio',
  tooLong: 'pronunciation.error.tooLong',
  invalidResult: 'pronunciation.error.invalidResult',
  unsupportedVersion: 'pronunciation.newerVersion',
  busy: 'pronunciation.error.busy',
  cancelled: 'pronunciation.error.cancelled',
  stale: 'pronunciation.error.stale',
  missing: 'pronunciation.error.missing',
  storage: 'pronunciation.historyError',
  conflict: 'pronunciation.error.conflict',
  engineError: 'pronunciation.error.engineError',
} satisfies Record<PronunciationError['code'], TranslationKey>;

export function pronunciationErrorKey(
  error: PronunciationError,
): TranslationKey {
  return errors[error.code];
}
