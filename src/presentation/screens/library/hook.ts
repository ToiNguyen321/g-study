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
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{
    archived: boolean;
    query: string;
    revision: number;
    result: MaterialResult<MaterialSummary[]>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const refresh = () => setRevision(value => value + 1);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      library.list({ archived, query }).then(result => {
        if (!cancelled) {
          setState({ archived, query, revision, result });
        }
      });
      return () => {
        cancelled = true;
      };
    }, [library, archived, query, revision]),
  );

  function openReader(materialId: string) {
    navigation.navigate('Reader', { materialId });
  }

  function editMaterial(original: Material | null) {
    showEditor({
      library,
      original,
      onSaved: refresh,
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
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return {
    archived,
    setArchived,
    query,
    setQuery,
    busy,
    refresh,
    openReader,
    result:
      state?.archived === archived &&
      state.query === query &&
      state.revision === revision
        ? state.result
        : null,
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
          refresh();
          showToast('library.conflict', { tone: 'error' });
        } else {
          editMaterial(result.value);
        }
      }),
    remove: (item: MaterialSummary) =>
      run(async () => {
        const result = await library.remove(item);
        refresh();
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
        refresh();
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
