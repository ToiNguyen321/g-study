import type { MaterialScope } from '@/domain/entities/material/material';
import {
  audioFailure,
  sampleAudioVoicePreviewText,
} from '@/domain/entities/audio/sample-audio';
import type {
  SampleAudioSource,
  SampleAudioVoice,
} from '@/domain/entities/audio/sample-audio';
import type { OfflineConfig } from '@/domain/entities/audio/offline-tts';
import { requestSpeechAudio } from '@/domain/use-cases/audio/sample-audio';
import { nativeSampleAudio } from '@/infrastructure/media/native-sample-audio';
import { alignReferenceAudio } from '@/infrastructure/media/native-audio-alignment';

import { localApp } from './local-app';
import { personalGemini } from './personal-gemini';

/** Generates the fixed English voice sample only when its local cache is empty. */
export function loadGeminiVoicePreview(
  scope: MaterialScope,
  voice: SampleAudioVoice,
  signal: AbortSignal,
) {
  return localApp
    .offlineTts(scope)
    .generateGeminiPreview(voice, signal, async () => {
      const response = await requestSpeechAudio(
        () => personalGemini.service(scope.ownerId, 'speech'),
        { text: sampleAudioVoicePreviewText, locale: 'en-US', voice },
        signal,
        true,
      );
      if (response.kind === 'left') return response;
      return response.value.mimeType.toLowerCase() === 'audio/wav'
        ? { kind: 'right', value: response.value.bytes }
        : audioFailure('invalidAudio');
    });
}

export function composeSampleAudio(
  scope: MaterialScope,
  locale: string,
  voice: string,
) {
  const legacy = localApp.sampleAudio(scope, {
    locale,
    voice,
    files: nativeSampleAudio.files,
    digest: personalGemini.digest,
    loadAi: () => personalGemini.service(scope.ownerId, 'speech'),
  });
  const offline = localApp.offlineTts(scope);
  return {
    alignReferenceAudio,
    player: localApp.offlinePlayer,
    queue: localApp.offlineQueue,
    offlineSettings: offline.settingsFor,
    audio: legacy,
    prepareGeminiArticleTrial(
      sources: readonly SampleAudioSource[],
      signal: AbortSignal,
      cacheOnly: boolean,
    ) {
      return offline.prepareGeminiArticleTrial(sources, {
        locale,
        voice,
        signal,
        cacheOnly,
        async synthesize(text) {
          const result = await requestSpeechAudio(
            () => personalGemini.service(scope.ownerId, 'speech'),
            { text, locale, voice },
            signal,
            true,
          );
          if (result.kind === 'left') return result;
          return result.value.mimeType.toLowerCase() === 'audio/wav'
            ? { kind: 'right', value: result.value.bytes }
            : audioFailure('invalidAudio');
        },
      });
    },
    readSelected(
      source: SampleAudioSource,
      config: OfflineConfig | null,
      historical?: boolean,
    ) {
      return config
        ? offline.readSentence(source, config, historical)
        : legacy.read(source, historical);
    },
    generateSelected(
      source: SampleAudioSource,
      config: OfflineConfig | null,
      signal: AbortSignal,
    ) {
      // Use the source shown in the player. A settings change must never turn a local
      // generation action into consent to send the sentence to Gemini.
      return config
        ? offline.generateSentence(source, config, signal)
        : legacy.generate(source, signal, true);
    },
  };
}
