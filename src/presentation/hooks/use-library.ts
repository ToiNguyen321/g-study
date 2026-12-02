import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useLibrary() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(
    () =>
      localApp.library({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
}
