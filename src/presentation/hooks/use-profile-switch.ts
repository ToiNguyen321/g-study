import { useCallback, useRef } from 'react';

import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

/** Stops tracked playback before selecting a profile and publishes only committed state. */
export function useProfileSwitch() {
  const { profile, languageProfile } = useLocalWorkspace();
  const { publishWorkspace } = useLocalWorkspaceActions();
  const pending = useRef(false);
  return useCallback(
    async (id: string): Promise<boolean> => {
      if (id === languageProfile.id) return true;
      if (pending.current) return false;
      pending.current = true;
      try {
        await localApp.stopProfilePlayback();
        const result = await localApp.switchLanguageProfile(profile.id, id);
        if (result.kind === 'left') return false;
        publishWorkspace(result.value);
        return true;
      } catch {
        return false;
      } finally {
        pending.current = false;
      }
    },
    [languageProfile.id, profile.id, publishWorkspace],
  );
}
