import { useIsFocused } from '@react-navigation/native';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { personalGemini } from '@/di/personal-gemini';
import type { AiMetadata } from '@/domain/entities/ai/ai';
import type {
  Annotation,
  HighlightColor,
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
import { isSingleReaderWord } from '@/domain/use-cases/reader/selection';

import { useReader } from '@/presentation/hooks/use-reader';
import { useLearningSuggestion } from '@/presentation/hooks/use-learning-suggestion';
import { useTranslation } from '@/presentation/hooks/use-translation';
import { useTranslationEditorOverlay } from '@/presentation/components/translation-editor/overlay';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';
import type { SegmentTranslation } from '@/domain/entities/translation/translation';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

import { AnnotationSheet } from './components/annotation-sheet';
import { runArticleTranslation } from './translate-all';

export type ReaderSource = Pick<ReaderLocation, 'segmentId' | 'contentVersion'>;

export type ReaderTranslationMode = 'manual' | 'current' | 'notes' | 'all';

export function useReaderViewModel(materialId: string, source?: ReaderSource) {
  const vocabulary = useVocabulary();
  const translation = useTranslation();
  const ai = useLearningSuggestion();
  const showTranslationEditor = useTranslationEditorOverlay();
  const [translationMode, setMode] = useState<ReaderTranslationMode>('manual');
  const [visibilityOverrides, setVisibilityOverrides] = useState<
    Map<string, boolean>
  >(() => new Map());
  const [translatingSegmentId, setTranslatingSegmentId] = useState<
    string | null
  >(null);
  const [translatingAll, setTranslatingAll] = useState(false);
  const [translateProgress, setTranslateProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const batchAbort = useRef<AbortController | null>(null);
  const [translated, setTranslated] = useState<{
    version: number;
    entries: Map<string, SegmentTranslation>;
  } | null>(null);
  const showVocabularyEditor = useVocabularyEditorOverlay();
  const [vocabularyRevision, setVocabularyRevision] = useState(0);
  const [vocabularyEvidence, setVocabularyEvidence] = useState<{
    materialId: string;
    version: number;
    value: ReaderVocabulary;
  } | null>(null);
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
  const headerHeight = useRef<number>(undefined);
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
      batchAbort.current?.abort();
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
    if (!focused || version === undefined) {
      return;
    }
    let active = true;
    vocabulary.readerVocabulary(materialId, version).then(response => {
      if (!active) {
        return;
      }
      if (response.kind === 'right') {
        setVocabularyEvidence({ materialId, version, value: response.value });
      } else {
        setVocabularyEvidence(null);
        showToast(vocabularyErrorKey(response.error), { tone: 'error' });
      }
    });
    return () => {
      active = false;
    };
  }, [focused, vocabulary, materialId, version, vocabularyRevision, showToast]);
  const readerMarks = useMemo(
    () =>
      vocabularyEvidence &&
      vocabularyEvidence.materialId === materialId &&
      vocabularyEvidence.version === version
        ? createReaderMarkLookup(vocabularyEvidence.value)
        : null,
    [vocabularyEvidence, materialId, version],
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
        setResult(previous => {
          if (
            previous?.kind !== 'right' ||
            previous.value.contentVersion !== document.contentVersion
          )
            return previous;
          // Playback can save the position while a note editor updates the document.
          return {
            kind: 'right',
            value: { ...previous.value, currentSegmentId: segmentId },
          };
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
          sentenceAnnotations: document.annotations.filter(
            item => item.segmentId === segment.id,
          ),
          reader,
          onVocabularySaved() {
            setVocabularyRevision(value => value + 1);
          },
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
          onMutation(
            mutation: ReaderResult<Annotation | null>,
            replaced?: Annotation,
          ) {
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
                item => item.id !== (mutation.value?.id ?? replaced?.id),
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
            if (
              mutation.value?.note &&
              isSingleReaderWord(mutation.value.text) &&
              translations?.get(segment.id)?.origin === 'ai'
            ) {
              setVisibilityOverrides(previous => {
                if (!previous.get(segment.id)) return previous;
                const next = new Map(previous);
                next.delete(segment.id);
                return next;
              });
            }
          },
        }),
      {
        titleKey: original
          ? 'reader.annotation.edit'
          : 'reader.annotation.noteWord',
        scroll: false,
        fillContent: true,
        contentPadding: false,
        snapPoints: ['100%'],
        screenHeaderHeight: headerHeight.current,
        onRequestClose: dismiss => (requestClose ? requestClose() : dismiss()),
      },
    );
  }

  const translations =
    translated?.version === version ? translated?.entries : undefined;

  async function editVocabularyNote(vocabularyId: string) {
    const word = await vocabulary.get(vocabularyId);
    if (!mounted.current) return;
    if (word.kind === 'left') {
      showToast(vocabularyErrorKey(word.error), { tone: 'error' });
      return;
    }
    overlay.current = showVocabularyEditor(
      { kind: 'word', original: word.value },
      () => setVocabularyRevision(value => value + 1),
    );
  }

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
        setVisibilityOverrides(previous =>
          new Map(previous).set(value.segmentId, true),
        );
      },
    });
  }

  async function quickHighlight(segment: ReaderSegment, color: HighlightColor) {
    if (document === null || pending.current || refreshing) {
      return;
    }
    const location: ReaderLocation = {
      materialId,
      contentVersion: document.contentVersion,
      segmentId: segment.id,
    };
    const existing = document.annotations.find(
      item =>
        item.segmentId === segment.id &&
        item.kind === 'highlight' &&
        item.start === 0 &&
        item.end === segment.text.length,
    );
    pending.current = true;
    setSaving(true);
    setWriteError(null);
    try {
      if (existing && existing.color === color) {
        const removed = await reader.deleteAnnotation(existing);
        if (removed.kind === 'left') {
          reconcile(removed.error);
          return;
        }
        setResult(previous =>
          previous?.kind === 'right'
            ? {
                kind: 'right',
                value: {
                  ...previous.value,
                  annotations: previous.value.annotations.filter(
                    item => item.id !== existing.id,
                  ),
                },
              }
            : previous,
        );
        return;
      }
      const outcome = existing
        ? await reader.updateAnnotation(existing, null, color)
        : await reader.addAnnotation({
            ...location,
            start: 0,
            end: segment.text.length,
            text: segment.text,
            kind: 'highlight',
            note: null,
            color,
          });
      if (outcome.kind === 'left') {
        reconcile(outcome.error);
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
          item => item.id !== existing?.id,
        );
        annotations.push(outcome.value);
        return { kind: 'right', value: { ...previous.value, annotations } };
      });
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function setTranslationMode(mode: ReaderTranslationMode) {
    if (translationMode === mode) return;
    setMode(mode);
    setVisibilityOverrides(new Map());
  }

  function isTranslationVisible(
    segmentId: string,
    items: readonly Annotation[],
  ) {
    const override = visibilityOverrides.get(segmentId);
    if (override !== undefined) return override;
    const notes = items.filter(item => item.note?.trim());
    // A personal word gloss replaces the automatic AI sentence translation.
    if (
      translations?.get(segmentId)?.origin !== 'manual' &&
      notes.some(item => isSingleReaderWord(item.text))
    ) {
      return false;
    }
    return (
      translationMode === 'all' ||
      (translationMode === 'current' &&
        document?.currentSegmentId === segmentId) ||
      (translationMode === 'notes' && notes.length > 0)
    );
  }

  function toggleTranslationVisibility(
    segmentId: string,
    items: readonly Annotation[],
  ) {
    const visible = isTranslationVisible(segmentId, items);
    setVisibilityOverrides(previous =>
      new Map(previous).set(segmentId, !visible),
    );
  }

  async function persistSegmentTranslation(
    segmentId: string,
    text: string,
    meta: AiMetadata,
  ) {
    if (version === undefined) return false;
    const saved = await translation.save({
      materialId,
      contentVersion: version,
      segmentId,
      origin: 'ai',
      provider: meta.provider,
      model: meta.model,
      text,
      original: translations?.get(segmentId) ?? null,
    });
    if (!mounted.current) {
      return false;
    }
    if (saved.kind === 'left') {
      showToast(translationErrorKey(saved.error), { tone: 'error' });
      return false;
    }
    setTranslated(previous =>
      previous?.version === version
        ? {
            version,
            entries: new Map(previous.entries).set(
              saved.value.segmentId,
              saved.value,
            ),
          }
        : previous,
    );
    return true;
  }

  function cancelTranslateAll() {
    batchAbort.current?.abort();
  }

  async function translateAll(retranslateAll = false) {
    if (
      !document ||
      version === undefined ||
      !translations ||
      refreshing ||
      saving ||
      translatingSegmentId !== null ||
      translatingAll
    ) {
      return;
    }
    const targets = retranslateAll
      ? document.segments
      : document.segments.filter(item => !translations.has(item.id));
    if (targets.length === 0) {
      setVisibilityOverrides(new Map());
      setMode('all');
      return;
    }

    const controller = new AbortController();
    batchAbort.current = controller;
    setTranslatingAll(true);
    setTranslateProgress({ done: 0, total: targets.length });
    setVisibilityOverrides(new Map());
    setMode('all');

    try {
      const service = await personalGemini.service(profile.id);
      if (controller.signal.aborted || !mounted.current) return;
      if (!service) {
        showToast(studyAiErrorKey('notConfigured'), { tone: 'error' });
        return;
      }

      const outcome = await runArticleTranslation({
        targets,
        sourceLanguage: languageProfile.targetLanguage,
        targetLanguage: languageProfile.explanationLanguage,
        service,
        signal: controller.signal,
        persist: persistSegmentTranslation,
        onProgress: (completed, total) => {
          if (mounted.current) {
            setTranslateProgress({ done: completed, total });
          }
        },
      });

      if (outcome.error && outcome.error !== 'cancelled' && mounted.current) {
        showToast(studyAiErrorKey(outcome.error), { tone: 'error' });
      } else if (
        !controller.signal.aborted &&
        mounted.current &&
        outcome.completed === targets.length
      ) {
        showToast('reader.translateAllDone', { tone: 'success' });
      }
    } catch {
      if (!controller.signal.aborted && mounted.current) {
        showToast(studyAiErrorKey('unavailable'), { tone: 'error' });
      }
    } finally {
      if (batchAbort.current === controller) {
        batchAbort.current = null;
      }
      if (mounted.current) {
        setTranslatingAll(false);
        setTranslateProgress(null);
      }
    }
  }

  async function quickTranslate(segment: ReaderSegment) {
    if (
      version === undefined ||
      !translations ||
      refreshing ||
      saving ||
      translatingSegmentId !== null ||
      translatingAll
    ) {
      return;
    }
    setTranslatingSegmentId(segment.id);
    try {
      await ai.generate(
        {
          task: 'translate',
          input: {
            text: segment.text,
            sourceLanguage: languageProfile.targetLanguage,
            targetLanguage: languageProfile.explanationLanguage,
          },
        },
        async response => {
          const savedOk = await persistSegmentTranslation(
            segment.id,
            response.output.translatedText,
            response.metadata,
          );
          if (savedOk && mounted.current) {
            setVisibilityOverrides(previous =>
              new Map(previous).set(segment.id, true),
            );
          }
        },
      );
    } finally {
      if (mounted.current) {
        setTranslatingSegmentId(null);
      }
    }
  }

  useEffect(() => {
    if (ai.error) {
      showToast(studyAiErrorKey(ai.error), { tone: 'error' });
      ai.setError(null);
    }
  }, [ai, showToast]);

  return {
    result,
    translationMode,
    setTranslationMode,
    translations,
    editTranslation,
    quickTranslate,
    translateAll,
    cancelTranslateAll,
    translatingAll,
    translateProgress,
    translatingSegmentId,
    isTranslationVisible,
    toggleTranslationVisibility,
    document,
    writeError,
    saving,
    refreshing,
    reload,
    selectSegment,
    quickHighlight,
    showAnnotation,
    setHeaderHeight: (height: number) => {
      headerHeight.current = height;
    },
    editVocabularyNote,
    setReadingPreference,
    editMaterial,
    readerMarks,
    refreshVocabulary: () => setVocabularyRevision(value => value + 1),
  };
}
