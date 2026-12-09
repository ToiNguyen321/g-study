import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { localApp } from '@/di/local-app';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import nativeMedia from '@/specs/NativeGStudyMedia';

/** Learning-content rollout remains gated. App-version policy checks run in Release too. */
export const remoteUpdatesEnabled = __DEV__;

export function useUpdates() {
  const checker = useMemo(() => localApp.remoteUpdates(), []);
  const state = useSyncExternalStore(checker.subscribe, checker.getSnapshot);
  useEffect(() => {
    checker.hydrate().catch(() => {});
  }, [checker]);
  return { ...state, checker };
}

/** Metadata checks once per process. Daily English retains its foreground/reconnect lifecycle; neither blocks local startup. */
export function useUpdateLifecycle() {
  const { profile, languageProfile } = useLocalWorkspace();
  useEffect(() => {
    let alive = true;
    const checker = localApp.remoteUpdates();
    if (remoteUpdatesEnabled) localApp.reconcileRemoteContent().catch(() => {});
    const refresh = () => {
      if (AppState.currentState !== 'active') return;
      checker
        .checkAtStartup()
        .then(() => {
          if (
            !remoteUpdatesEnabled ||
            !alive ||
            AppState.currentState !== 'active' ||
            checker.getSnapshot().online === false
          )
            return;
          return localApp
            .dailyEnglish()
            .refresh(
              { ownerId: profile.id, languageProfileId: languageProfile.id },
              checker.getSnapshot().manifest?.dailyContent,
            );
        })
        .catch(() => {
          /* Home keeps its offline snapshot; a failed automatic daily refresh does not interrupt reading. */
        });
    };
    refresh();
    const network = nativeMedia?.onLearningConnectivity?.(({ online }) => {
      checker.setConnectivity(online);
      if (online) refresh();
      else localApp.invalidateRemoteUpdates();
    });
    const observe = (active: boolean) => {
      nativeMedia?.observeLearningConnectivity?.(active).catch(() => {});
    };
    observe(AppState.currentState === 'active');
    const state = AppState.addEventListener('change', next => {
      observe(next === 'active');
      if (next === 'active') refresh();
      else localApp.invalidateRemoteUpdates();
    });
    return () => {
      alive = false;
      localApp.invalidateRemoteUpdates();
      network?.remove();
      state.remove();
      observe(false);
    };
  }, [profile.id, languageProfile.id]);
}
