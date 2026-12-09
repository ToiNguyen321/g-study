import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { localApp } from '@/di/local-app';

export function useDownloadJob() {
  const batch = useMemo(() => localApp.learningDownloads(), []);
  const snapshot = useSyncExternalStore(batch.subscribe, batch.getSnapshot);
  useEffect(() => {
    batch.hydrate().catch(() => {});
  }, [batch]);
  return { ...snapshot, batch };
}
