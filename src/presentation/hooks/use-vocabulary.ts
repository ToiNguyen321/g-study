import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useVocabulary() {
  const { profile, languageProfile } = useLocalWorkspace();
  const { id: languageProfileId, explanationLanguage } = languageProfile;
  return useMemo(
    () =>
      localApp.vocabulary(
        { ownerId: profile.id, languageProfileId },
        explanationLanguage,
      ),
    [profile.id, languageProfileId, explanationLanguage],
  );
}
