import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useReview() {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const languageProfileId = languageProfile.id;
  return useMemo(
    () => localApp.review({ ownerId, languageProfileId }),
    [ownerId, languageProfileId],
  );
}

export function useStudy() {
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const languageProfileId = languageProfile.id;
  return useMemo(
    () => localApp.study({ ownerId, languageProfileId }),
    [ownerId, languageProfileId],
  );
}
