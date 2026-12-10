import type { OfflineTranslationError } from '@/domain/services/offline-translation';
import type { TranslationKey } from '@/locales/i18n';

/** Maps stable local SDK errors without exposing native details or content. */
export const offlineTranslationErrorKeys = {
  unsupported: 'offlineTranslation.unsupported',
  modelMissing: 'offlineTranslation.modelMissing',
  busy: 'offlineTranslation.busy',
  cancelled: 'offlineTranslation.cancelled',
  invalidInput: 'offlineTranslation.invalidInput',
  tooLong: 'offlineTranslation.tooLong',
  invalidResponse: 'offlineTranslation.invalidResponse',
  downloadFailed: 'offlineTranslation.downloadFailed',
  downloadTimeout: 'offlineTranslation.downloadTimeout',
  downloadWaitStopped: 'offlineTranslation.downloadWaitStopped',
  wifiRequired: 'offlineTranslation.wifiRequired',
  networkUnavailable: 'offlineTranslation.networkUnavailable',
  modelError: 'offlineTranslation.modelError',
} satisfies Record<OfflineTranslationError['code'], TranslationKey>;
