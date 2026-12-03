import { useMemo } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useOfflineTts() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(
    () =>
      localApp.offlineTts({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
}
