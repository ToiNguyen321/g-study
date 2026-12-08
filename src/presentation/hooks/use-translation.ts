import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useTranslation() {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const {
    id: languageProfileId,
    targetLanguage: sourceLanguage,
    explanationLanguage: targetLanguage,
  } = languageProfile;
  return useMemo(
    () =>
      localApp.translation(
        { ownerId, languageProfileId },
        { sourceLanguage, targetLanguage },
        async () => null,
      ),
    [ownerId, languageProfileId, sourceLanguage, targetLanguage],
  );
}
