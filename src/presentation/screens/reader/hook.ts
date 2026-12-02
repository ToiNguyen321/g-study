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

import { useReader } from '@/presentation/hooks/use-reader';
import { useLearningSuggestion } from '@/presentation/hooks/use-learning-suggestion';
import { useTranslation } from '@/presentation/hooks/use-translation';
import { useTranslationEditorOverlay } from '@/presentation/components/translation-editor/overlay';
import { translationErrorKey } from '@/presentation/components/translation-editor/labels';
import type { SegmentTranslation } from '@/domain/entities/translation/translation';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';

import { AnnotationSheet } from './components/annotation-sheet';

export type ReaderSource = Pick<ReaderLocation, 'segmentId' | 'contentVersion'>;

export type ReaderTranslationMode = 'manual' | 'current' | 'notes' | 'all';

function chunkSegmentsForBatch(
  segments: ReaderSegment[],
  maxItems = 12,
  maxChars = 2800,
): ReaderSegment[][] {
  const batches: ReaderSegment[][] = [];
  let current: ReaderSegment[] = [];
  let charCount = 0;
  for (const segment of segments) {
    if (
      current.length > 0 &&
      (current.length >= maxItems || charCount + segment.text.length > maxChars)
    ) {
      batches.push(current);
      current = [];
      charCount = 0;
    }
    current.push(segment);
    charCount += segment.text.length;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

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

  function isTranslationVisible(segmentId: string, hasNote: boolean) {
    const override = visibilityOverrides.get(segmentId);
    if (override !== undefined) return override;
    return (
      translationMode === 'all' ||
      (translationMode === 'current' &&
        document?.currentSegmentId === segmentId) ||
      (translationMode === 'notes' && hasNote)
    );
  }

  function toggleTranslationVisibility(segmentId: string, hasNote: boolean) {
    const visible = isTranslationVisible(segmentId, hasNote);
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

    let done = 0;
    try {
      const service = await personalGemini.service(profile.id);
      if (controller.signal.aborted || !mounted.current) return;
      if (!service) {
        showToast(studyAiErrorKey('notConfigured'), { tone: 'error' });
        return;
      }

      const batches = chunkSegmentsForBatch(targets);
      for (const batch of batches) {
        if (controller.signal.aborted || !mounted.current) break;

        const batchResponse = await service.generate(
          {
            task: 'translateBatch',
            input: {
              items: batch.map(item => ({ id: item.id, text: item.text })),
              sourceLanguage: languageProfile.targetLanguage,
              targetLanguage: languageProfile.explanationLanguage,
            },
          },
          {
            signal: controller.signal,
            consent: { discloseExternalProcessing: true },
          },
        );
        if (controller.signal.aborted || !mounted.current) break;

        const translatedMap = new Map<
          string,
          { text: string; metadata: AiMetadata }
        >();

        if (batchResponse.kind === 'right') {
          for (const entry of batchResponse.value.output.translations) {
            translatedMap.set(entry.id, {
              text: entry.translatedText,
              metadata: batchResponse.value.metadata,
            });
          }
        } else if (batchResponse.error.code !== 'unsupported') {
          if (batchResponse.error.code !== 'cancelled') {
            showToast(studyAiErrorKey(batchResponse.error.code), {
              tone: 'error',
            });
          }
          break;
        }

        // Fallback to single-sentence translate when batch task is unsupported or omits an id.
        let abortedOrFailed = false;
        for (const segment of batch) {
          if (controller.signal.aborted || !mounted.current) {
            abortedOrFailed = true;
            break;
          }
          let entry = translatedMap.get(segment.id);
          if (!entry) {
            const single = await service.generate(
              {
                task: 'translate',
                input: {
                  text: segment.text,
                  sourceLanguage: languageProfile.targetLanguage,
                  targetLanguage: languageProfile.explanationLanguage,
                },
              },
              {
                signal: controller.signal,
                consent: { discloseExternalProcessing: true },
              },
            );
            if (controller.signal.aborted || !mounted.current) {
              abortedOrFailed = true;
              break;
            }
            if (single.kind === 'left') {
              if (single.error.code !== 'cancelled') {
                showToast(studyAiErrorKey(single.error.code), {
                  tone: 'error',
                });
              }
              abortedOrFailed = true;
              break;
            }
            entry = {
              text: single.value.output.translatedText,
              metadata: single.value.metadata,
            };
          }

          const savedOk = await persistSegmentTranslation(
            segment.id,
            entry.text,
            entry.metadata,
          );
          if (!savedOk) {
            abortedOrFailed = true;
            break;
          }
          done += 1;
          if (mounted.current) {
            setTranslateProgress({ done, total: targets.length });
          }
        }
        if (abortedOrFailed) break;
      }

      if (
        !controller.signal.aborted &&
        mounted.current &&
        done === targets.length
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
    setReadingPreference,
    editMaterial,
    readerMarks,
  };
}
