import { useMemo } from 'react';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

/** Captures immutable owner/profile scope for T21; the repository rechecks activation at commit. */
export function useLearning() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(() => {
    const scope = {
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    };
    return {
      scope,
      placement: localApp.placement(scope),
      lessons: localApp.lessons(scope),
    };
  }, [profile.id, languageProfile.id]);
}
