import type { MistakeError } from '@/domain/entities/mistake/mistake';
import type { TranslationKey } from '@/locales/i18n';

const labels = {
  storage: 'mistakes.error.storage',
  notFound: 'mistakes.error.notFound',
  conflict: 'mistakes.error.conflict',
  validation: 'mistakes.error.validation',
} satisfies Record<MistakeError['code'], TranslationKey>;

export function mistakeErrorKey(error: MistakeError): TranslationKey {
  return labels[error.code];
}
