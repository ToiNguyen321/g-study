import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import type { SampleAudioSource } from '@/domain/entities/audio/sample-audio';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type { MaterialScope } from '@/domain/entities/material/material';
import { localApp } from './local-app';

/** Composes sentence playback and local synthesis from the installed offline model. */
export function composeSampleAudio(scope: MaterialScope) {
  const offline = localApp.offlineTts(scope);
  return {
    player: localApp.offlinePlayer,
    queue: localApp.offlineQueue,
    offlineSettings: offline.settingsFor,
    readSelected(
      source: SampleAudioSource,
      config: OfflineConfig | null,
      historical?: boolean,
    ) {
      return config
        ? offline.readSentence(source, config, historical)
        : Promise.resolve(audioFailure('offlineModelMissing'));
    },
    generateSelected(
      source: SampleAudioSource,
      config: OfflineConfig | null,
      signal: AbortSignal,
    ) {
      return config
        ? offline.generateSentence(source, config, signal)
        : Promise.resolve(audioFailure('offlineModelMissing'));
    },
  };
}
