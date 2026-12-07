import { useEffect, useMemo, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { AiOutputs } from '@/domain/entities/ai/ai';
import { defaultHighlightColor } from '@/domain/entities/reader/reader';
import type {
  Annotation,
  HighlightColor,
  ReaderLocation,
  ReaderSegment,
  ReaderSelection,
} from '@/domain/entities/reader/reader';
import type {
  ReaderError,
  ReaderResult,
} from '@/domain/repositories/reader-repository';
import type { VocabularyError } from '@/domain/repositories/vocabulary-repository';
import type { ReaderService } from '@/domain/use-cases/reader/reader';
import {
  isSingleReaderWord,
  readerWords,
} from '@/domain/use-cases/reader/selection';
import { useLearningSuggestion } from '@/presentation/hooks/use-learning-suggestion';
import { useVocabulary } from '@/presentation/hooks/use-vocabulary';
import { useDictionaryLookup } from '@/presentation/hooks/use-dictionary-lookup';
import type { DictionarySense } from '@/domain/services/offline-dictionary';

type NoteDraft = { note: string; color: HighlightColor; saveWordNote: boolean };

export type AnnotationSheetProps = {
  location: ReaderLocation;
  segment: ReaderSegment;
  original?: Annotation;
  sentenceAnnotations: readonly Annotation[];
  reader: ReaderService;
  dismiss: () => void;
  registerClose: (close: () => void) => void;
  onSaveVocabulary: (selection: ReaderSelection) => void;
  onVocabularySaved?: () => void;
  onMutation: (
    result: ReaderResult<Annotation | null>,
    original?: Annotation,
  ) => void;
};

export function useAnnotationSheet({
  location,
  segment,
  original,
  sentenceAnnotations,
  reader,
  dismiss,
  registerClose,
  onMutation,
  onSaveVocabulary,
  onVocabularySaved,
}: AnnotationSheetProps) {
  const { languageProfile, settings } = useLocalWorkspace();
  const vocabulary = useVocabulary();
  const ai = useLearningSuggestion();
  const [selectionState, setSelectionState] = useState<
    ReadonlySet<number> | 'whole'
  >(() => new Set());
  const wholeSentence = selectionState === 'whole';
  const selectedWords = wholeSentence ? null : selectionState;
  const words = useMemo(
    () => (original ? [] : readerWords(segment.text)),
    [original, segment.text],
  );
  const firstIndex = words.findIndex(word => selectedWords?.has(word.start));
  const selectedCount = selectedWords?.size ?? 0;
  const selectedRange =
    firstIndex === -1
      ? []
      : words.slice(firstIndex, firstIndex + selectedCount);
  // Individual taps toggle independently. Only an unbroken token range can be saved.
  const hasSelectionGap =
    selectedRange.length !== selectedCount ||
    selectedRange.some(word => !selectedWords?.has(word.start));
  const start = selectedRange[0]?.start;
  const end = selectedRange[selectedRange.length - 1]?.end;
  let selection: ReaderSelection | null = original ?? null;
  if (wholeSentence) {
    selection = { start: 0, end: segment.text.length, text: segment.text };
  } else if (!hasSelectionGap && start !== undefined && end !== undefined) {
    selection = { start, end, text: segment.text.slice(start, end) };
  }
  const [drafts, setDrafts] = useState<Map<string, NoteDraft>>(() => new Map());
  const selectionKey = selection && `${selection.start}:${selection.end}`;
  const canLookupDictionary = !wholeSentence && selection !== null;
  const dictionary = useDictionaryLookup(
    canLookupDictionary ? selection?.text ?? '' : '',
    languageProfile.id,
    `${location.materialId}:${location.contentVersion}:${segment.id}:${selectionKey}`,
    segment.text,
  );
  const matchingAnnotations = selection
    ? sentenceAnnotations.filter(
        entry =>
          entry.start === selection.start &&
          entry.end === selection.end &&
          entry.text === selection.text,
      )
    : [];
  // Prefer a note if older data has both a note and a highlight at the same range.
  const annotation =
    original ??
    matchingAnnotations.find(entry => entry.kind === 'note') ??
    matchingAnnotations[0];
  const savedNote = annotation?.note ?? '';
  const savedColor = annotation?.color ?? defaultHighlightColor;
  const draft = selectionKey === null ? undefined : drafts.get(selectionKey);
  const note = draft?.note ?? savedNote;
  const color = draft?.color ?? savedColor;
  const saveWordNote = draft?.saveWordNote ?? true;
  const dirty = drafts.size > 0;
  const [keywordMeaning, setKeywordMeaning] = useState<
    AiOutputs['explainVocabulary'] | null
  >(null);
  const keywordSense = keywordMeaning && {
    meaning: keywordMeaning.meaning,
    definition: '',
    example: keywordMeaning.example ?? '',
    exampleTranslation: keywordMeaning.exampleTranslation ?? '',
  };
  const [savingKeyword, setSavingKeyword] = useState(false);
  const [keywordSaved, setKeywordSaved] = useState(false);
  const [keywordError, setKeywordError] = useState<VocabularyError | null>(
    null,
  );
  const [confirm, setConfirm] = useState<
    'delete' | 'discard' | 'vocabulary' | null
  >(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ReaderError | null>(null);
  const canSaveHighlightedVocabulary = !annotation && !wholeSentence;
  const canSaveWordNote =
    !wholeSentence && selection !== null && isSingleReaderWord(selection.text);
  const pending = useRef(false);

  useEffect(() => {
    registerClose(() => {
      if (pending.current) {
        return;
      }
      if (!dirty) {
        dismiss();
      } else {
        setConfirm('discard');
      }
    });
  }, [dirty, dismiss, registerClose]);

  // Drafts stay with their exact range when the user tries another occurrence.
  function updateDraft(change: Partial<NoteDraft>) {
    if (selectionKey === null || pending.current) return;
    setError(null);
    setDrafts(previous => {
      const next = {
        ...(previous.get(selectionKey) ?? {
          note: savedNote,
          color: savedColor,
          saveWordNote: true,
        }),
        ...change,
      };
      const updated = new Map(previous);
      if (
        next.note === savedNote &&
        next.color === savedColor &&
        next.saveWordNote
      ) {
        updated.delete(selectionKey);
      } else {
        updated.set(selectionKey, next);
      }
      return updated;
    });
  }

  function clearKeywordState() {
    setKeywordMeaning(null);
    setKeywordSaved(false);
    setKeywordError(null);
    ai.cancel();
  }

  function toggleWholeSentence() {
    if (pending.current) return;
    setSelectionState(previous => (previous === 'whole' ? new Set() : 'whole'));
    setError(null);
    clearKeywordState();
  }

  function chooseWord(word: ReaderSelection) {
    if (pending.current) return;
    setError(null);
    clearKeywordState();
    setSelectionState(previous => {
      const next = previous === 'whole' ? new Set<number>() : new Set(previous);
      if (next.has(word.start)) next.delete(word.start);
      else next.add(word.start);
      return next;
    });
  }

  function explainKeyword() {
    if (!selection || pending.current || ai.loading) return;
    clearKeywordState();
    return ai.generate(
      {
        task: 'explainVocabulary',
        input: {
          term: selection.text,
          context: segment.text,
          sourceLanguage: languageProfile.targetLanguage,
          explanationLanguage: languageProfile.explanationLanguage,
        },
      },
      result => setKeywordMeaning(result.output),
    );
  }

  async function quickSaveKeyword() {
    if (
      !selection ||
      !keywordMeaning ||
      !keywordSense ||
      pending.current ||
      keywordSaved
    ) {
      return;
    }
    const wordType = readerWords(selection.text).length > 1 ? 'phrase' : 'word';
    pending.current = true;
    setSavingKeyword(true);
    setKeywordError(null);
    try {
      const existing = await vocabulary.find(selection.text, wordType);
      if (existing.kind === 'left') {
        setKeywordError(existing.error);
        return;
      }
      const saved = await vocabulary.save({
        word: {
          surfaceForm: selection.text,
          type: wordType,
          personalNote: '',
          phonetic: keywordMeaning.phonetic,
          partOfSpeech: keywordMeaning.partOfSpeech,
        },
        existingId: existing.value?.id,
        source: { ...location, ...selection },
        sense: { kind: 'new', draft: keywordSense },
      });
      if (saved.kind === 'left') {
        setKeywordError(saved.error);
        return;
      }
      setKeywordSaved(true);
      onVocabularySaved?.();
    } finally {
      pending.current = false;
      setSavingKeyword(false);
    }
  }

  async function mutate(action: 'note' | 'highlight' | 'delete') {
    if (!selection || pending.current) {
      return;
    }
    if (action === 'note' && !note.trim()) {
      setError({ code: 'noteRequired' });
      return;
    }
    if (action === 'highlight' && (annotation?.kind === 'note' || note.trim()))
      return;
    if (action === 'delete' && !annotation) return;

    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const wordNote =
        action === 'note' && canSaveWordNote && saveWordNote
          ? ({ saveWordNote: true } as const)
          : undefined;
      let result: ReaderResult<Annotation | null>;
      if (action === 'delete' && annotation) {
        const deleted = await reader.deleteAnnotation(annotation);
        result =
          deleted.kind === 'left' ? deleted : { kind: 'right', value: null };
      } else if (annotation) {
        result = await reader.updateAnnotation(
          annotation,
          action === 'highlight' ? null : note,
          color,
          wordNote,
        );
      } else {
        const kind = action === 'highlight' ? 'highlight' : 'note';
        result = await reader.addAnnotation(
          {
            ...location,
            ...selection,
            kind,
            note,
            color,
          },
          wordNote ??
            (action === 'highlight' && canSaveHighlightedVocabulary
              ? {
                  phonetic: keywordMeaning?.phonetic,
                  partOfSpeech: keywordMeaning?.partOfSpeech,
                  suggestedSense: keywordSense ?? undefined,
                }
              : undefined),
        );
      }
      onMutation(result, annotation);
      if (result.kind === 'right') {
        if (
          wordNote ||
          (action === 'highlight' && canSaveHighlightedVocabulary)
        ) {
          onVocabularySaved?.();
        }
        dismiss();
      } else {
        setError(result.error);
      }
    } finally {
      pending.current = false;
      setSaving(false);
      setConfirm(null);
    }
  }

  return {
    translationPair: {
      sourceLanguage: languageProfile.targetLanguage,
      targetLanguage: languageProfile.explanationLanguage,
    },
    words,
    annotation,
    note,
    setNote: (value: string) => updateDraft({ note: value }),
    dictionary,
    canLookupDictionary,
    applyDictionarySense(sense: DictionarySense) {
      if (!canLookupDictionary || pending.current || confirm !== null) return;
      // User text stays first. Selecting a suggestion appends it rather than
      // replacing this occurrence's draft or touching another occurrence.
      const alreadyIncluded = note
        .split(/\r?\n/u)
        .some(line => line.trim() === sense.meaning.trim());
      if (!alreadyIncluded) {
        updateDraft({
          note: note.trim() ? `${note}\n${sense.meaning}` : sense.meaning,
        });
      }
      dictionary.clear();
    },
    canSaveWordNote,
    saveWordNote,
    toggleSaveWordNote: () => updateDraft({ saveWordNote: !saveWordNote }),
    color,
    setColor: (value: HighlightColor) => updateDraft({ color: value }),
    wholeSentence,
    toggleWholeSentence,
    hasSelectionGap,
    selectedWords,
    selection,
    chooseWord,
    ai,
    keywordMeaning,
    explainKeyword,
    quickSaveKeyword,
    savingKeyword,
    keywordSaved,
    keywordError,
    autoSaveHighlightedVocabulary:
      canSaveHighlightedVocabulary && settings.autoSaveHighlightedVocabulary,
    confirm,
    setConfirm,
    openVocabulary() {
      if (!selection || pending.current) return;
      if (dirty) {
        setConfirm('vocabulary');
      } else {
        onSaveVocabulary(selection);
      }
    },
    discardAndOpenVocabulary() {
      if (selection && !pending.current) onSaveVocabulary(selection);
    },
    saving,
    error,
    mutate,
  };
}
