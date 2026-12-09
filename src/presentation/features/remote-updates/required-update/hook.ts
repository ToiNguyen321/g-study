import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useAppBuildInfo } from '@/app/app-build-info';
import { requiredAppUpdate } from '@/domain/remote-updates/notices';
import { useUpdates } from '../use-updates';

/** Await device policy hydration before mounting any learner navigation, even offline or before onboarding. */
export function useRequiredUpdate() {
  const updates = useUpdates();
  const [hydration, setHydration] = useState<'loading' | 'ready' | 'failed'>(
    'loading',
  );
  const build = useAppBuildInfo();
  useEffect(() => {
    let alive = true;
    updates.checker.hydrate().then(
      () => {
        if (alive) setHydration('ready');
      },
      () => {
        if (alive) setHydration('failed');
      },
    );
    return () => {
      alive = false;
    };
  }, [updates.checker]);
  return {
    ...updates,
    hydration,
    release: requiredAppUpdate(updates.appPolicy, Platform.OS, build),
    async retry() {
      if (hydration !== 'ready') {
        setHydration('loading');
        try {
          await updates.checker.hydrate();
          setHydration('ready');
        } catch {
          setHydration('failed');
          return;
        }
      }
      await updates.checker.refresh(true);
    },
  };
}
