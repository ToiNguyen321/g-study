import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { localApp } from '@/di/local-app';
import { useUpdates } from '@/presentation/features/remote-updates/use-updates';
import { useLearning } from './use-learning';
import { projectCatalog } from '@/domain/remote-updates/catalog';
import type { CatalogEntry } from '@/domain/remote-updates/catalog';
import type { LearningLevel } from '@/domain/learning/content';

/** Metadata projection owner shared by discovery and the download manager. Large official bodies are fetched only for details/import. */
export function useOfficialCatalog() {
  const updates = useUpdates(),
    learning = useLearning();
  const items = useMemo(() => localApp.remoteItems(), []);
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [confirmedLevel, setConfirmedLevel] = useState<LearningLevel | null>(
    null,
  );
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const token = useRef(0);
  const load = useCallback(async () => {
    const generation = ++token.current;
    setLoading(true);
    try {
      const [bundled, registry, progress, level] = await Promise.all([
        localApp.learningCatalog(),
        items.registry(),
        learning.lessons.progress(),
        learning.placement.level(),
      ]);
      if (generation === token.current) {
        setEntries(
          projectCatalog(bundled, updates.catalog, registry, progress),
        );
        setConfirmedLevel(level?.level ?? null);
        setFailed(false);
      }
    } catch {
      if (generation === token.current) setFailed(true);
    } finally {
      if (generation === token.current) setLoading(false);
    }
  }, [items, learning.lessons, learning.placement, updates.catalog]);
  useFocusEffect(
    useCallback(() => {
      load();
      return () => {
        token.current++;
      };
    }, [load]),
  );
  useEffect(
    () =>
      items.subscribe(() => {
        load();
      }),
    [items, load],
  );
  return {
    ...updates,
    entries,
    confirmedLevel,
    loading,
    failed,
    load,
    scope: learning.scope,
    items,
  };
}
