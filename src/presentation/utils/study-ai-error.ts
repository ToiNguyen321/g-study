import type { AiFailureCode } from '@/domain/entities/ai/ai';
import type { TranslationKey } from '@/locales/i18n';

const aiLabels: Partial<Record<AiFailureCode, TranslationKey>> = {
  disabled: 'studyAi.notConfigured',
  notConfigured: 'studyAi.notConfigured',
  offline: 'studyAi.error.offline',
  timeout: 'studyAi.error.timeout',
  quota: 'studyAi.error.quota',
  unauthorized: 'studyAi.error.unauthorized',
  invalidResponse: 'studyAi.error.response',
  invalidInput: 'studyAi.inputLimit',
  payloadTooLarge: 'studyAi.inputLimit',
};

export function studyAiErrorKey(error: AiFailureCode): TranslationKey {
  return aiLabels[error] ?? 'studyAi.error.unavailable';
}
