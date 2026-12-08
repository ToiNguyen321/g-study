import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { readSpeakingAudio } from '@/infrastructure/media/native-recording';
import { useMemo } from 'react';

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
        async () => null,
      ),
    [ownerId, languageProfileId, locale],
  );
}
