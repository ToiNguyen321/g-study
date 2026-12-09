import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useOfficialCatalog } from '@/presentation/features/learning/use-official-catalog';
import { useDownloadJob } from '@/presentation/features/learning/use-download-job';
import {
  initialSelection,
  matchesSelection,
} from '@/domain/remote-updates/catalog';
import type { ContentSelection } from '@/domain/remote-updates/catalog';
import { planDownloads } from '@/domain/remote-updates/planner';
import type { DownloadEntry } from './types';

/** Selection belongs to this screen; the batch belongs to the app and survives navigation. */
export function useLearningDownloads(entry: DownloadEntry) {
  const catalog = useOfficialCatalog(),
    downloads = useDownloadJob(),
    navigation = useNavigation();
  const [selection, setSelection] = useState<ContentSelection>({
    levels: [],
    kinds: ['lesson', 'deck'],
    topics: [],
  });
  const [only, setOnly] = useState(entry?.itemKey ?? null);
  const [error, setError] = useState(false),
    [busy, setBusy] = useState(false);
  const initialized = useRef(false);
  useEffect(() => {
    if (catalog.loading || initialized.current) return;
    initialized.current = true;
    const item = catalog.entries.find(i => i.key === entry?.itemKey);
    const initial = initialSelection(
      catalog.entries,
      catalog.confirmedLevel,
      item ? { level: item.level } : entry,
    );
    if (item) initial.kinds = [item.kind];
    setSelection(initial);
  }, [catalog.loading, catalog.entries, catalog.confirmedLevel, entry]);
  const selectedEntries = useMemo(
    () =>
      only ? catalog.entries.filter(i => i.key === only) : catalog.entries,
    [only, catalog.entries],
  );
  const plan = useMemo(
    () =>
      catalog.manifest
        ? planDownloads(
            catalog.manifest,
            selectedEntries,
            selection,
            catalog.scope,
            downloads.batch.canUnpack,
          )
        : null,
    [
      catalog.manifest,
      selectedEntries,
      selection,
      catalog.scope,
      downloads.batch.canUnpack,
    ],
  );
  async function run(action: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await action();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  function start(
    confirmed: NonNullable<typeof plan>,
    manifest: NonNullable<typeof catalog.manifest>,
  ) {
    if (
      confirmed.scope.ownerId !== catalog.scope.ownerId ||
      confirmed.scope.languageProfileId !== catalog.scope.languageProfileId ||
      catalog.checker.getSnapshot().manifest?.learningContent.sha256 !==
        confirmed.catalogHash ||
      catalog.checker.getSnapshot().manifest?.revision !== confirmed.revision
    ) {
      setError(true);
      return;
    }
    return run(() => downloads.batch.start(confirmed, manifest));
  }

  return {
    ...catalog,
    ...downloads,
    selection,
    plan,
    error,
    busy,
    setSelection(value: ContentSelection) {
      setOnly(null);
      setSelection(value);
    },
    start,
    async removalPreview() {
      try {
        return await catalog.items.removalPreview(
          (
            await catalog.items.registry()
          ).filter(item => matchesSelection(item, selection)),
          catalog.scope,
        );
      } catch {
        setError(true);
        return null;
      }
    },
    remove: (items: Parameters<typeof catalog.items.remove>[0]) =>
      run(() => catalog.items.remove(items, catalog.scope)),
    back: navigation.goBack,
    pause: () => downloads.batch.pause(),
    cancel: () => run(() => downloads.batch.cancel()),
    resume: () => run(() => downloads.batch.resume(catalog.scope)),
  };
}
