import type { AudioFailure } from '@/domain/entities/audio/sample-audio';
import type { TranslationKey } from '@/locales/i18n';
import { studyAiErrorKey } from './study-ai-error';

const audioKeys = {
  missing: 'sampleAudio.missing',
  storage: 'sampleAudio.storage',
  stale: 'reader.error.stale',
  unavailable: 'sampleAudio.unavailable',
  invalidAudio: 'sampleAudio.invalid',
  trialBoundaries: 'reader.audio.material.trialBoundaries',
  cancelled: 'sampleAudio.cancelled',
  offlineModelMissing: 'offlineTts.error.modelMissing',
  offlineModelInvalid: 'offlineTts.error.modelInvalid',
  offlineDownloadFailed: 'offlineTts.error.download',
  offlineDownloadBusy: 'offlineTts.error.downloadBusy',
  offlineDownloadCancelled: 'offlineTts.error.downloadCancelled',
  offlineDownloadTimeout: 'offlineTts.error.downloadTimeout',
  offlineNetworkUnavailable: 'offlineTts.error.network',
  offlineStorageFull: 'offlineTts.error.space',
  offlineBusy: 'offlineTts.error.busy',
  offlineInvalidText: 'offlineTts.error.text',
} satisfies Record<Exclude<AudioFailure['code'], 'ai'>, TranslationKey>;

export function offlineTtsErrorKey(error: AudioFailure): TranslationKey {
  return error.code === 'ai'
    ? studyAiErrorKey(error.reason)
    : audioKeys[error.code];
}
