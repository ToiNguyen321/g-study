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

type SelectionMode = 'word' | 'phrase' | 'whole';

export type AnnotationSheetProps = {
  location: ReaderLocation;
  segment: ReaderSegment;
  original?: Annotation;
  reader: ReaderService;
  dismiss: () => void;
  registerClose: (close: () => void) => void;
  onSaveVocabulary: (selection: ReaderSelection) => void;
  onVocabularySaved?: () => void;
  onMutation: (result: ReaderResult<Annotation | null>) => void;
};

export function useAnnotationSheet({
  location,
  segment,
  original,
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
  const [mode, setMode] = useState<SelectionMode>('word');
  const [selection, setSelection] = useState<ReaderSelection | null>(
    original ?? null,
  );
  const [selectedWords, setSelectedWords] = useState<Set<number>>(
    new Set(original ? [original.start] : []),
  );
  const [note, setNote] = useState(original?.note ?? '');
  const [saveWordNote, setSaveWordNote] = useState(true);
  const [color, setColor] = useState<HighlightColor>(
    original?.color ?? defaultHighlightColor,
  );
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
  const canSaveHighlightedVocabulary = !original && mode !== 'whole';
  const canSaveWordNote =
    mode !== 'whole' &&
    selection !== null &&
    isSingleReaderWord(selection.text);
  const pending = useRef(false);
  const words = useMemo(
    () => (original ? [] : readerWords(segment.text)),
    [original, segment.text],
  );

  useEffect(() => {
    registerClose(() => {
      if (pending.current) {
        return;
      }
      if (
        note === (original?.note ?? '') &&
        color === (original?.color ?? defaultHighlightColor)
      ) {
        dismiss();
      } else {
        setConfirm('discard');
      }
    });
  }, [color, dismiss, note, original, registerClose]);

  function clearKeywordState() {
    setKeywordMeaning(null);
    setKeywordSaved(false);
    setKeywordError(null);
    ai.cancel();
  }

  function changeMode(next: SelectionMode) {
    if (pending.current || mode === next) return;
    setMode(next);
    setSelectedWords(new Set());
    setSelection(
      next === 'whole'
        ? { start: 0, end: segment.text.length, text: segment.text }
        : null,
    );
    setError(null);
    clearKeywordState();
  }

  function chooseWord(word: ReaderSelection) {
    if (pending.current || mode === 'whole') return;
    setError(null);
    clearKeywordState();
    if (mode === 'word') {
      setSelection(word);
      setSelectedWords(new Set([word.start]));
    } else if (mode === 'phrase') {
      setSelectedWords(previous => {
        const next = new Set(previous);
        if (next.has(word.start)) next.delete(word.start);
        else next.add(word.start);
        const selected = words.filter(item => next.has(item.start));
        if (selected.length === 0) {
          setSelection(null);
        } else {
          const start = selected[0].start;
          const end = selected[selected.length - 1].end;
          setSelection({ start, end, text: segment.text.slice(start, end) });
        }
        return next;
      });
    }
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
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const wordNote =
        action === 'note' && canSaveWordNote && saveWordNote
          ? ({ saveWordNote: true } as const)
          : undefined;
      let result: ReaderResult<Annotation | null>;
      if (action === 'delete' && original) {
        const deleted = await reader.deleteAnnotation(original);
        result =
          deleted.kind === 'left' ? deleted : { kind: 'right', value: null };
      } else if (original) {
        result = await reader.updateAnnotation(
          original,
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
      onMutation(result);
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
    words,
    note,
    setNote,
    canSaveWordNote,
    saveWordNote,
    setSaveWordNote,
    color,
    setColor,
    mode,
    changeMode,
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
      if (note.trim().length > 0) {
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
