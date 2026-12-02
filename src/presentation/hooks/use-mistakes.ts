import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useMistakes() {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const languageProfileId = languageProfile.id;
  return useMemo(
    () => localApp.mistakes({ ownerId, languageProfileId }),
    [ownerId, languageProfileId],
  );
}
