import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { personalGemini } from '@/di/personal-gemini';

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
        () => personalGemini.service(ownerId),
      ),
    [ownerId, languageProfileId, sourceLanguage, targetLanguage],
  );
}
