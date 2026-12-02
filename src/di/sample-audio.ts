import type { MaterialScope } from '@/domain/entities/material/material';
import { nativeSampleAudio } from '@/infrastructure/media/native-sample-audio';

import { localApp } from './local-app';
import { personalGemini } from './personal-gemini';

export function composeSampleAudio(
  scope: MaterialScope,
  locale: string,
  voice: string,
) {
  return {
    player: nativeSampleAudio.player,
    audio: localApp.sampleAudio(scope, {
      locale,
      voice,
      files: nativeSampleAudio.files,
      digest: personalGemini.digest,
      loadAi: () => personalGemini.service(scope.ownerId, 'speech'),
    }),
  };
}
