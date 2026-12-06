import { useEffect, useRef, useState } from 'react';
import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';

/** Coordinates first-run persistence and ignores callbacks from an old workspace. */
export function useOnboardingViewModel() {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const activeScope = useRef('');
  activeScope.current = `${profile.id}:${languageProfile.id}:${settings.id}`;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function finish(sample: boolean) {
    if (pending.current) return;
    pending.current = true;
    const scope = activeScope.current;
    const current = () => mounted.current && activeScope.current === scope;
    setBusy(true);
    setError(false);
    const result = sample
      ? await localApp.openSample({
          ownerId: profile.id,
          languageProfileId: languageProfile.id,
        })
      : null;
    if (!current()) {
      pending.current = false;
      return;
    }
    if (result?.kind === 'left') {
      setError(true);
      pending.current = false;
      setBusy(false);
      return;
    }
    const completed = await localApp.completeOnboarding(
      settings,
      result?.kind === 'right' ? result.value : undefined,
    );
    if (!current()) {
      pending.current = false;
      return;
    }
    if (completed.kind === 'left') {
      setError(true);
      pending.current = false;
      setBusy(false);
      return;
    }
    const reloaded = await reloadWorkspace();
    if (!current()) {
      pending.current = false;
      return;
    }
    if (reloaded.kind === 'left') {
      setError(true);
    }
    pending.current = false;
    setBusy(false);
  }
  return { busy, error, finish };
}
