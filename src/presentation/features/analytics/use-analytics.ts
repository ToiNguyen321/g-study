import { useMemo } from 'react';
import { localApp } from '@/di/local-app';
import { useLocalWorkspace } from '@/app/local-workspace-provider';

/** Stable repository for the active owner/profile, invalidated on workspace changes. */
export function useAnalytics() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(
    () =>
      localApp.analytics({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
}
