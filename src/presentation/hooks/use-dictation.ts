import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useDictation() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(
    () =>
      localApp.dictation(
        {
          ownerId: profile.id,
          languageProfileId: languageProfile.id,
        },
        languageProfile.targetLanguage,
      ),
    [profile.id, languageProfile.id, languageProfile.targetLanguage],
  );
}
