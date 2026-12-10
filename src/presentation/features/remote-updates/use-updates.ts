import { reminderContentUpdates } from '@/di/reminder-content';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { localApp } from '@/di/local-app';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import nativeMedia from '@/specs/NativeGStudyMedia';

/** Product updates, inbox and learning content are available in every build.
 * Debug tooling must never decide which product features a learner receives. */
export const remoteUpdatesEnabled = true;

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
    reminderContentUpdates.hydrate().catch(() => {});
    if (remoteUpdatesEnabled) localApp.reconcileRemoteContent().catch(() => {});
    const refreshReminderContent = () => {
      if (
        remoteUpdatesEnabled &&
        alive &&
        AppState.currentState === 'active' &&
        checker.getSnapshot().online !== false
      )
        reminderContentUpdates
          .refresh(checker.getSnapshot().manifest?.studyReminders)
          .catch(() => {});
    };
    const unsubscribeContent = checker.subscribe(refreshReminderContent);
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
          reminderContentUpdates
            .refresh(checker.getSnapshot().manifest?.studyReminders)
            .catch(() => {});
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
      else {
        localApp.invalidateRemoteUpdates();
        reminderContentUpdates.invalidate();
      }
    });
    const observe = (active: boolean) => {
      nativeMedia?.observeLearningConnectivity?.(active).catch(() => {});
    };
    observe(AppState.currentState === 'active');
    const state = AppState.addEventListener('change', next => {
      observe(next === 'active');
      if (next === 'active') refresh();
      else {
        localApp.invalidateRemoteUpdates();
        reminderContentUpdates.invalidate();
      }
    });
    return () => {
      alive = false;
      localApp.invalidateRemoteUpdates();
      reminderContentUpdates.invalidate();
      unsubscribeContent();
      network?.remove();
      state.remove();
      observe(false);
    };
  }, [profile.id, languageProfile.id]);
}
