import type { AiFailureCode } from '@/domain/entities/ai/ai';
import type { TranslationKey } from '@/locales/i18n';

const aiLabels: Partial<Record<AiFailureCode, TranslationKey>> = {
  disabled: 'studyAi.notConfigured',
  notConfigured: 'studyAi.notConfigured',
  offline: 'settings.gemini.error.offline',
  timeout: 'settings.gemini.error.timeout',
  quota: 'settings.gemini.error.quota',
  unauthorized: 'settings.gemini.error.unauthorized',
  invalidResponse: 'settings.gemini.error.response',
  invalidInput: 'studyAi.inputLimit',
  payloadTooLarge: 'studyAi.inputLimit',
};

export function studyAiErrorKey(error: AiFailureCode): TranslationKey {
  return aiLabels[error] ?? 'settings.gemini.error.unavailable';
}
