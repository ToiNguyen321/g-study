import { useMemo } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

export function useReader() {
  const { profile, languageProfile } = useLocalWorkspace();
  return useMemo(
    () =>
      localApp.reader({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
}
