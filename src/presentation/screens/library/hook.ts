import { useDebouncedSearch } from '@/presentation/hooks/use-debounced-search';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type {
  Material,
  MaterialSummary,
} from '@/domain/entities/material/material';
import type { MaterialResult } from '@/domain/repositories/material-repository';
import { useOverlays } from '@/presentation/components/overlay-host/hook';

import { useMaterialEditorOverlay } from '@/presentation/components/material-editor/overlay';
import { libraryErrorKey } from '@/presentation/components/material-editor/error-key';

export function useLibraryViewModel() {
  const navigation = useNavigation();
  const { profile, languageProfile } = useLocalWorkspace();
  const library = useMemo(
    () =>
      localApp.library({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const { showToast } = useOverlays();
  const showEditor = useMaterialEditorOverlay();
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState('');
  const search = useDebouncedSearch(query);
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    source: typeof library;
    archived: boolean;
    query: string;
    revision: number;
    result: MaterialResult<MaterialSummary[]>;
  } | null>(null);
  const [cached, setCached] = useState<{
    source: typeof library;
    archived: boolean;
    query: string;
    items: MaterialSummary[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const retryCount = useRef(0);
  const loadingRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const refresh = () => {
    if (loadingRef.current || retryCount.current >= 3) return;
    loadingRef.current = true;
    retryCount.current++;
    setRevision(value => value + 1);
  };

  // A successful mutation must refresh even when the read-retry budget was exhausted.
  const reloadAfterChange = () => {
    retryCount.current = 0;
    setRevision(value => value + 1);
  };
  const readScope = useRef({ library, archived, query: search });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const previous = readScope.current;
      if (
        previous.library !== library ||
        previous.archived !== archived ||
        previous.query !== search
      ) {
        retryCount.current = 0;
        readScope.current = { library, archived, query: search };
      }
      loadingRef.current = true;
      setLoading(true);
      library
        .list({ archived, query: search })
        .catch(cause => ({
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        }))
        .then(result => {
          if (!cancelled) {
            setState({
              source: library,
              archived,
              query: search,
              revision,
              result,
            });
            if (result.kind === 'right') {
              setCached({
                source: library,
                archived,
                query: search,
                items: result.value,
              });
              retryCount.current = 0;
            }
          }
        })
        .finally(() => {
          if (!cancelled) {
            loadingRef.current = false;
            setLoading(false);
          }
        });
      return () => {
        cancelled = true;
      };
    }, [library, archived, search, revision]),
  );

  function openReader(materialId: string) {
    navigation.navigate('Reader', { materialId });
  }

  function editMaterial(original: Material | null) {
    showEditor({
      library,
      original,
      onSaved: reloadAfterChange,
      onRead: openReader,
      onStudy: materialId => navigation.navigate('Review', { materialId }),
    });
  }

  async function run(action: () => Promise<void>) {
    if (pending.current) {
      return;
    }
    pending.current = true;
    setBusy(true);
    try {
      await action();
    } catch {
      // Boundary rejections need user feedback too; retain the list and never report a successful write.
      showToast('library.storageError', { tone: 'error' });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const current =
    state?.source === library &&
    state.archived === archived &&
    state.query === search &&
    state.revision === revision
      ? state.result
      : null;
  const items =
    current?.kind === 'right'
      ? current.value
      : cached?.source === library &&
        cached.archived === archived &&
        cached.query === search
      ? cached.items
      : null;
  return {
    items,
    loading,
    canRetry: !loading && retryCount.current < 3,
    retryExhausted: !loading && retryCount.current >= 3,
    archived,
    setArchived,
    query,
    setQuery,
    busy,
    refresh,
    openReader,
    result: current,
    create() {
      if (!pending.current) {
        setArchived(false);
        setQuery('');
        editMaterial(null);
      }
    },
    edit: (id: string) =>
      run(async () => {
        const result = await library.get(id);
        if (result.kind === 'left') {
          showToast(libraryErrorKey(result.error), { tone: 'error' });
        } else if (result.value.archived) {
          reloadAfterChange();
          showToast('library.conflict', { tone: 'error' });
        } else {
          editMaterial(result.value);
        }
      }),
    remove: (item: MaterialSummary) =>
      run(async () => {
        const result = await library.remove(item);
        reloadAfterChange();
        showToast(
          result.kind === 'left'
            ? libraryErrorKey(result.error)
            : 'library.deletedToast',
          { tone: result.kind === 'left' ? 'error' : 'success' },
        );
      }),
    toggleArchive: (item: MaterialSummary) =>
      run(async () => {
        const result = await library.setArchived(item, !item.archived);
        reloadAfterChange();
        if (result.kind === 'left') {
          showToast(libraryErrorKey(result.error), { tone: 'error' });
        } else {
          showToast(
            result.value.archived
              ? 'library.archivedToast'
              : 'library.restoredToast',
            { tone: 'success' },
          );
        }
      }),
  };
}
