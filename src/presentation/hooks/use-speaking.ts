import { useMemo } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { personalGemini } from '@/di/personal-gemini';
import { readSpeakingAudio } from '@/infrastructure/media/native-recording';

export function useSpeaking() {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const { id: languageProfileId, locale } = languageProfile;
  return useMemo(
    () =>
      localApp.speaking(
        { ownerId, languageProfileId },
        locale,
        readSpeakingAudio,
        () => personalGemini.service(ownerId, 'speaking'),
      ),
    [ownerId, languageProfileId, locale],
  );
}
