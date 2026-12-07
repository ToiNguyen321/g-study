import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { DictionarySense } from '@/domain/services/offline-dictionary';
import type { AiOutputs } from '@/domain/entities/ai/ai';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { useLearningSuggestion } from '@/presentation/hooks/use-learning-suggestion';
import { readerWords } from '@/domain/use-cases/reader/selection';
import type {
  SenseDraft,
  VocabularyDetail,
  VocabularySense,
  VocabularySource,
  WordDraft,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  SenseChoice,
  VocabularyError,
} from '@/domain/repositories/vocabulary-repository';
import { useVocabulary } from '@/presentation/hooks/use-vocabulary';

export type VocabularyEditorMode =
  | {
      kind: 'create';
      source?: VocabularySource;
      context?: string;
      suggestion?: ImportItem;
    }
  | { kind: 'word'; original: VocabularyDetail }
  | { kind: 'sense'; wordId: string; term: string; original?: VocabularySense };

export type VocabularyEditorProps = {
  mode: VocabularyEditorMode;
  dismiss: () => void;
  registerClose: (close: () => void) => void;
  onSaved: (id: string) => void;
};

const emptySense = {
  meaning: '',
  definition: '',
  example: '',
  exampleTranslation: '',
};

type EditorChoice = Exclude<SenseChoice, { kind: 'new' }> | { kind: 'new' };

type WordLookup = {
  term: string;
  type: WordDraft['type'];
  word: VocabularyDetail | null;
};

/** Catalog suggestions use the short form when saved without a Reader range. */
export function isSuggestedVocabulary(mode: VocabularyEditorMode) {
  return mode.kind === 'create' && !mode.source && !!mode.suggestion;
}

function initialWord(mode: VocabularyEditorMode): WordDraft {
  if (mode.kind === 'word') {
    const { surfaceForm, type, personalNote, lemma, phonetic, partOfSpeech } =
      mode.original;
    return { surfaceForm, type, personalNote, lemma, phonetic, partOfSpeech };
  }
  const surfaceForm =
    mode.kind === 'create'
      ? mode.source?.text ?? mode.suggestion?.term ?? ''
      : '';
  return {
    surfaceForm,
    type: readerWords(surfaceForm).length > 1 ? 'phrase' : 'word',
    personalNote: '',
    ...(mode.kind === 'create' && mode.suggestion
      ? {
          phonetic: mode.suggestion.phonetic,
          partOfSpeech: mode.suggestion.partOfSpeech,
        }
      : {}),
  };
}

export function useVocabularyEditor({
  mode,
  dismiss,
  registerClose,
  onSaved,
}: VocabularyEditorProps) {
  const vocabulary = useVocabulary();
  const { languageProfile } = useLocalWorkspace();
  const ai = useLearningSuggestion();
  const [suggestion, setSuggestion] = useState<
    AiOutputs['explainVocabulary'] | null
  >(null);
  const [appliedSuggestion, setAppliedSuggestion] = useState(false);
  const [baselineWord] = useState(() => initialWord(mode));
  const [baselineSense] = useState<SenseDraft>(() =>
    mode.kind === 'sense' && mode.original
      ? mode.original
      : mode.kind === 'create' && mode.suggestion
      ? {
          ...emptySense,
          meaning: mode.suggestion.meaning,
          example: mode.suggestion.example ?? '',
          exampleTranslation: mode.suggestion.exampleTranslation ?? '',
          sourceAttribution: mode.suggestion.sourceAttribution,
        }
      : emptySense,
  );
  const [word, setWord] = useState(baselineWord);
  const [sense, setSense] = useState<SenseDraft>(baselineSense);
  const [lookupResult, setLookupResult] = useState<WordLookup | null>(null);
  const [choice, setChoice] = useState<EditorChoice | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [error, setError] = useState<VocabularyError | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const { surfaceForm, type } = word;
  const compact = isSuggestedVocabulary(mode);
  const requiresMeaning = mode.kind === 'create' && !mode.source;

  // Compare against the initial snapshot so no-op inputs, re-selected chips, or cleared text do not prompt.
  const dirty =
    word.surfaceForm !== baselineWord.surfaceForm ||
    word.type !== baselineWord.type ||
    word.personalNote !== baselineWord.personalNote ||
    (word.lemma ?? '') !== (baselineWord.lemma ?? '') ||
    (word.phonetic ?? '') !== (baselineWord.phonetic ?? '') ||
    (word.partOfSpeech ?? '') !== (baselineWord.partOfSpeech ?? '') ||
    sense.meaning !== baselineSense.meaning ||
    sense.definition !== baselineSense.definition ||
    sense.example !== baselineSense.example ||
    sense.exampleTranslation !== baselineSense.exampleTranslation ||
    sense.sourceAttribution !== baselineSense.sourceAttribution ||
    choice !== null;

  useEffect(() => {
    if (mode.kind !== 'create' || !surfaceForm.trim()) {
      return;
    }
    let active = true;
    const lookup = () => {
      vocabulary.find(surfaceForm, type).then(result => {
        if (active) {
          setLookupResult({
            term: surfaceForm,
            type,
            word: result.kind === 'right' ? result.value : null,
          });
        }
      });
    };
    if (compact) lookup();
    const timer = compact ? undefined : setTimeout(lookup, 200);
    return () => {
      active = false;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [compact, mode.kind, surfaceForm, type, vocabulary]);

  const currentLookup =
    lookupResult?.term === surfaceForm && lookupResult.type === type
      ? lookupResult
      : null;
  const match = currentLookup?.word ?? null;
  const checkingSuggestion = compact && !!surfaceForm.trim() && !currentLookup;
  const normalizedMeaning = englishLanguageProcessor.normalize(sense.meaning);
  const suggestionAlreadySaved =
    compact &&
    !!normalizedMeaning &&
    !!match?.senses.some(
      existing =>
        englishLanguageProcessor.normalize(existing.meaning) ===
        normalizedMeaning,
    );
  const missingRequiredFields =
    requiresMeaning &&
    (!englishLanguageProcessor.normalize(surfaceForm) ||
      choice?.kind === 'none' ||
      (!normalizedMeaning && choice?.kind !== 'existing'));
  const needsDuplicateChoice =
    mode.kind === 'create' && !!match && !compact && !choice;
  const saveBlocked =
    ai.loading ||
    !!match?.archived ||
    checkingSuggestion ||
    suggestionAlreadySaved ||
    missingRequiredFields;

  const requestClose = useCallback(() => {
    if (pending.current) return;
    if (dirty) setConfirmDiscard(true);
    else dismiss();
  }, [dirty, dismiss]);

  useEffect(() => {
    registerClose(requestClose);
  }, [registerClose, requestClose]);

  function changeWord<T extends keyof WordDraft>(key: T, value: WordDraft[T]) {
    if ((word[key] ?? '') === (value ?? '')) return;
    setError(null);
    if (key === 'surfaceForm' || key === 'type') {
      if (key === 'surfaceForm')
        setSense(current => ({ ...current, sourceAttribution: undefined }));
      setChoice(null);
      setLookupResult(null);
      setSuggestion(null);
      ai.setError(null);
    }
    setWord(current => ({ ...current, [key]: value }));
  }

  function changeSense(key: keyof SenseDraft, value: string) {
    if (sense[key] === value) return;
    setError(null);
    setSense(current => ({
      ...current,
      [key]: value,
      ...(key === 'meaning' ? { sourceAttribution: undefined } : {}),
    }));
  }

  async function save() {
    if (pending.current || confirmDiscard || saveBlocked) {
      return;
    }
    if (needsDuplicateChoice) {
      setError({ code: 'duplicateWord', existingId: match.id });
      return;
    }
    pending.current = true;
    setSaving(true);
    setError(null);
    try {
      const result =
        mode.kind === 'word'
          ? await vocabulary.updateWord(mode.original, word)
          : mode.kind === 'sense'
          ? await vocabulary.saveSense(mode.wordId, sense, mode.original)
          : await vocabulary.save({
              word,
              existingId: match?.id,
              source: mode.source,
              sense:
                choice?.kind === 'new'
                  ? { kind: 'new', draft: sense }
                  : choice ??
                    (sense.meaning.trim()
                      ? { kind: 'new', draft: sense }
                      : { kind: 'none' }),
            });
      if (result.kind === 'left') {
        setError(result.error);
        if (result.error.code === 'duplicateWord' && mode.kind === 'create') {
          const checked = await vocabulary.get(result.error.existingId);
          if (checked.kind === 'right') {
            setLookupResult({ term: surfaceForm, type, word: checked.value });
          } else {
            setError(checked.error);
          }
        }
      } else {
        const id =
          mode.kind === 'word'
            ? mode.original.id
            : mode.kind === 'sense'
            ? mode.wordId
            : result.value;
        if (typeof id !== 'string') {
          throw new Error('Vocabulary save returned no word ID.');
        }
        onSaved(id);
        dismiss();
      }
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  const term = mode.kind === 'sense' ? mode.term : surfaceForm;

  function suggest() {
    setSuggestion(null);
    return ai.generate(
      {
        task: 'explainVocabulary',
        input: {
          term,
          context: mode.kind === 'create' ? mode.context ?? '' : '',
          sourceLanguage: languageProfile.targetLanguage,
          explanationLanguage: languageProfile.explanationLanguage,
        },
      },
      result => setSuggestion(result.output),
    );
  }

  function applySuggestion() {
    if (!suggestion || pending.current) return;
    setSense(current => ({
      ...current,
      meaning: suggestion.meaning,
      sourceAttribution: undefined,
      example: suggestion.example ?? current.example,
      exampleTranslation:
        suggestion.exampleTranslation ?? current.exampleTranslation,
    }));
    if (mode.kind === 'create' && !match) {
      setWord(current => ({
        ...current,
        phonetic: suggestion.phonetic ?? current.phonetic,
        partOfSpeech: suggestion.partOfSpeech ?? current.partOfSpeech,
      }));
    }
    setError(null);
    setAppliedSuggestion(true);
    setSuggestion(null);
  }

  function applyDictionarySense(
    value: DictionarySense,
    exampleTranslation?: string,
  ) {
    if (pending.current) return;
    setSense(current => ({
      ...current,
      meaning: value.meaning,
      example: current.example || value.example || '',
      exampleTranslation:
        current.exampleTranslation || exampleTranslation || '',
      sourceAttribution: value.source,
    }));
    if (mode.kind === 'create' && !match)
      setWord(current => ({
        ...current,
        phonetic: current.phonetic || value.phonetic,
        partOfSpeech: current.partOfSpeech || value.partOfSpeech,
      }));
    if (mode.kind === 'create' && match) setChoice({ kind: 'new' });
    setAppliedSuggestion(true);
    setError(null);
  }

  return {
    applyDictionarySense,
    ai,
    term,
    suggestion,
    suggest,
    appliedSuggestion,
    applySuggestion,
    dismissSuggestion: () => setSuggestion(null),
    word,
    sense,
    match,
    choice,
    error,
    saving,
    confirmDiscard,
    setConfirmDiscard,
    requestClose,
    requiresMeaning,
    saveDisabled: saveBlocked || needsDuplicateChoice,
    suggestionAlreadySaved,
    checkingSuggestion,
    changeWord,
    changeSense,
    save,
    choose(value: EditorChoice) {
      setChoice(value);
      setError(null);
    },
  };
}
