import { useIsFocused } from '@react-navigation/native';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type {
  Annotation,
  ReaderLocation,
  ReaderSegment,
  ReaderSelection,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';
import type {
  ReaderError,
  ReaderResult,
} from '@/domain/repositories/reader-repository';
import { libraryErrorKey } from '@/presentation/components/material-editor/error-key';
import { useMaterialEditorOverlay } from '@/presentation/components/material-editor/overlay';
import { useOverlays } from '@/presentation/components/overlay-host/hook';

import { useVocabulary } from '@/presentation/hooks/use-vocabulary';
import { useVocabularyEditorOverlay } from '@/presentation/components/vocabulary-editor/overlay';
import { vocabularyErrorKey } from '@/presentation/components/vocabulary-editor/labels';
import type { ReaderVocabulary } from '@/domain/entities/vocabulary/vocabulary';
import { createReaderMarkLookup } from '@/domain/use-cases/vocabulary/reader-marks';

import { useReader } from '@/presentation/hooks/use-reader';
import { useTranslation } from '@/presentation/hooks/use-translation';
import { useTranslationEditorOverlay } from '@/presentation/components/translation-editor/overlay';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';
import type { SegmentTranslation } from '@/domain/entities/translation/translation';

import { AnnotationSheet } from './components/annotation-sheet';

export type ReaderSource = Pick<ReaderLocation, 'segmentId' | 'contentVersion'>;

export function useReaderViewModel(materialId: string, source?: ReaderSource) {
  const vocabulary = useVocabulary();
  const translation = useTranslation();
  const showTranslationEditor = useTranslationEditorOverlay();
  const [bilingual, setBilingual] = useState(false);
  const [translated, setTranslated] = useState<{
    version: number;
    entries: Map<string, SegmentTranslation>;
  } | null>(null);
  const showVocabularyEditor = useVocabularyEditorOverlay();
  const [vocabularyRevision, setVocabularyRevision] = useState(0);
  const [vocabularyEvidence, setVocabularyEvidence] =
    useState<ReaderVocabulary | null>(null);
  const initialSource = useRef(source);
  const { profile, languageProfile } = useLocalWorkspace();
  const reader = useReader();
  const { showBottomSheet, showToast } = useOverlays();
  const showEditor = useMaterialEditorOverlay();
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof reader.read>
  > | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [writeError, setWriteError] = useState<ReaderError | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const overlay = useRef<{ dismiss(): void } | null>(null);

  useEffect(() => {
    let active = true;
    reader.read(materialId).then(value => {
      if (active) {
        const requested = initialSource.current;
        if (value.kind === 'right' && requested) {
          initialSource.current = undefined;
          const matches =
            value.value.contentVersion === requested.contentVersion &&
            value.value.segments.some(
              segment => segment.id === requested.segmentId,
            );
          setResult(
            matches
              ? {
                  kind: 'right',
                  value: {
                    ...value.value,
                    currentSegmentId: requested.segmentId,
                  },
                }
              : { kind: 'left', error: { code: 'stale' } },
          );
        } else {
          setResult(value);
        }
        setRefreshing(false);
      }
    });
    return () => {
      active = false;
    };
  }, [reader, materialId, attempt]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      overlay.current?.dismiss();
    };
  }, []);

  function reload() {
    if (pending.current) {
      return;
    }
    setWriteError(null);
    setRefreshing(true);
    setAttempt(value => value + 1);
  }

  const document = result?.kind === 'right' ? result.value : null;
  const version = document?.contentVersion;
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    if (version === undefined) return;
    let active = true;
    translation.list({ materialId, contentVersion: version }).then(value => {
      if (!active) return;
      if (value.kind === 'right') {
        setTranslated({
          version,
          entries: new Map(value.value.map(item => [item.segmentId, item])),
        });
      } else {
        setTranslated(null);
        showToast(translationErrorKey(value.error), { tone: 'error' });
      }
    });
    return () => {
      active = false;
    };
  }, [focused, materialId, version, attempt, translation, showToast]);

  useEffect(() => {
    setVocabularyEvidence(null);
    if (version === undefined) {
      return;
    }
    let active = true;
    vocabulary.readerVocabulary(materialId, version).then(response => {
      if (!active) {
        return;
      }
      if (response.kind === 'right') {
        setVocabularyEvidence(response.value);
      } else {
        showToast(vocabularyErrorKey(response.error), { tone: 'error' });
      }
    });
    return () => {
      active = false;
    };
  }, [vocabulary, materialId, version, vocabularyRevision, showToast]);
  const readerMarks = useMemo(
    () => vocabularyEvidence && createReaderMarkLookup(vocabularyEvidence),
    [vocabularyEvidence],
  );

  function reconcile(error: ReaderError) {
    if (['stale', 'archived', 'notFound', 'conflict'].includes(error.code)) {
      setRefreshing(true);
      setAttempt(value => value + 1);
    }
    setWriteError(error);
  }

  async function selectSegment(segmentId: string) {
    if (
      document === null ||
      pending.current ||
      refreshing ||
      document.currentSegmentId === segmentId
    ) {
      return;
    }
    pending.current = true;
    setSaving(true);
    setWriteError(null);
    try {
      const saved = await reader.setProgress({
        materialId,
        contentVersion: document.contentVersion,
        segmentId,
      });
      if (saved.kind === 'left') {
        reconcile(saved.error);
      } else {
        setResult({
          kind: 'right',
          value: { ...document, currentSegmentId: segmentId },
        });
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  async function editMaterial() {
    if (document === null || pending.current || refreshing) {
      return;
    }
    pending.current = true;
    setSaving(true);
    try {
      const library = localApp.library({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      });
      const original = await library.get(document.id);
      if (!mounted.current) {
        return;
      }
      if (original.kind === 'left') {
        showToast(libraryErrorKey(original.error), { tone: 'error' });
        reconcile(original.error);
      } else if (
        original.value.archived ||
        original.value.contentVersion !== document.contentVersion
      ) {
        reconcile({ code: original.value.archived ? 'archived' : 'stale' });
      } else {
        overlay.current = showEditor({
          library,
          original: original.value,
          onSaved: reload,
        });
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  async function setReadingPreference(
    preference:
      | { readingFontSize: ReadingFontSize }
      | { readingLineSpacing: ReadingLineSpacing },
  ) {
    if (document === null || pending.current || refreshing) return;
    const key =
      'readingFontSize' in preference
        ? 'readingFontSize'
        : 'readingLineSpacing';
    const value =
      'readingFontSize' in preference
        ? preference.readingFontSize
        : preference.readingLineSpacing;
    if (value === document[key]) return;

    pending.current = true;
    setSaving(true);
    setWriteError(null);
    try {
      const updated = await ('readingFontSize' in preference
        ? reader.setReadingFontSize(preference.readingFontSize)
        : reader.setReadingLineSpacing(preference.readingLineSpacing));
      if (updated.kind === 'left') {
        setWriteError(updated.error);
        return;
      }
      setResult({ kind: 'right', value: { ...document, ...preference } });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function showAnnotation(
    segment: ReaderSegment,
    onDismiss: () => void,
    original?: Annotation,
  ) {
    if (document === null || refreshing || saving) {
      return;
    }
    const location: ReaderLocation = {
      materialId,
      contentVersion: document.contentVersion,
      segmentId: segment.id,
    };
    let requestClose: (() => void) | undefined;
    overlay.current = showBottomSheet(
      ({ dismiss }) =>
        createElement(AnnotationSheet, {
          location,
          segment,
          original,
          reader,
          onSaveVocabulary(selection: ReaderSelection) {
            overlay.current = showVocabularyEditor(
              {
                kind: 'create',
                source: { ...location, ...selection },
                context: segment.text,
              },
              () => setVocabularyRevision(value => value + 1),
              onDismiss,
            );
          },
          dismiss: () => {
            dismiss();
            onDismiss();
          },
          registerClose: close => {
            requestClose = close;
          },
          onMutation(mutation: ReaderResult<Annotation | null>) {
            if (!mounted.current) {
              return;
            }
            if (mutation.kind === 'left') {
              reconcile(mutation.error);
              return;
            }
            setResult(previous => {
              if (
                previous?.kind !== 'right' ||
                previous.value.contentVersion !== location.contentVersion
              ) {
                return previous;
              }
              const annotations = previous.value.annotations.filter(
                item => item.id !== original?.id,
              );
              const changed = mutation.value;
              if (changed !== null) {
                annotations.push(changed);
              }
              return {
                kind: 'right',
                value: { ...previous.value, annotations },
              };
            });
          },
        }),
      {
        titleKey: original
          ? 'reader.annotation.edit'
          : 'reader.annotation.selection',
        scroll: true,
        onRequestClose: dismiss => (requestClose ? requestClose() : dismiss()),
      },
    );
  }

  const translations =
    translated?.version === version ? translated?.entries : undefined;

  function editTranslation(segment: ReaderSegment) {
    if (version === undefined || !translations || refreshing || saving) return;
    overlay.current = showTranslationEditor({
      location: { materialId, contentVersion: version, segmentId: segment.id },
      source: segment.text,
      original: translations.get(segment.id) ?? null,
      onSaved: value => {
        if (!mounted.current) return;
        setTranslated(previous =>
          previous?.version === version
            ? {
                version,
                entries: new Map(previous.entries).set(value.segmentId, value),
              }
            : previous,
        );
        setBilingual(true);
      },
    });
  }

  return {
    result,
    bilingual,
    setBilingual,
    translations,
    editTranslation,
    document,
    writeError,
    saving,
    refreshing,
    reload,
    selectSegment,
    showAnnotation,
    setReadingPreference,
    editMaterial,
    readerMarks,
  };
}
