import {
  vocabularyStatuses,
  vocabularyTypes,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  SenseDraft,
  SenseRevision,
  VocabularyFilter,
  VocabularySource,
  VocabularyStatus,
  VocabularyType,
  WordDraft,
  WordRevision,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  PreparedSense,
  SenseChoice,
  VocabularyError,
  VocabularyRepository,
} from '@/domain/repositories/vocabulary-repository';
import type { LanguageProcessor } from '@/domain/services/language-processor';
import {
  isSingleReaderWord,
  readerWords,
} from '@/domain/use-cases/reader/selection';

function rejected(
  code: Exclude<VocabularyError['code'], 'storage' | 'duplicateWord'>,
) {
  return { kind: 'left', error: { code } } as const;
}

export type VocabularyService = ReturnType<typeof createVocabulary>;

export function createVocabulary(
  repository: VocabularyRepository,
  processor: LanguageProcessor,
) {
  function prepareWord(input: WordDraft) {
    return {
      surfaceForm: input.surfaceForm.trim(),
      normalizedForm: processor.normalize(input.surfaceForm),
      type: input.type,
      personalNote: input.personalNote.trim(),
      lemma: input.lemma?.trim() || undefined,
      phonetic: input.phonetic?.trim() || undefined,
      partOfSpeech: input.partOfSpeech?.trim() || undefined,
    };
  }

  function prepareSense(input: SenseDraft): PreparedSense {
    return {
      meaning: input.meaning.trim(),
      normalizedMeaning: processor.normalize(input.meaning),
      definition: input.definition.trim(),
      example: input.example.trim(),
      exampleTranslation: input.exampleTranslation.trim(),
      sourceAttribution: input.sourceAttribution?.trim() || undefined,
    };
  }

  const service = {
    list: (filter: VocabularyFilter) =>
      repository.list({ ...filter, query: processor.normalize(filter.query) }),
    get: repository.get,
    find(surfaceForm: string, type: VocabularyType) {
      return repository.find(processor.normalize(surfaceForm), type);
    },
    async save(input: {
      word: WordDraft;
      existingId?: string;
      sense: SenseChoice;
      source?: VocabularySource;
    }) {
      const word = prepareWord(input.word);
      if (!word.normalizedForm) {
        return rejected('termRequired');
      }
      if (!vocabularyTypes.includes(word.type)) {
        return rejected('invalidValue');
      }
      const sense =
        input.sense.kind === 'new'
          ? ({ kind: 'new', draft: prepareSense(input.sense.draft) } as const)
          : input.sense;
      if (sense.kind === 'new' && !sense.draft.normalizedMeaning) {
        return rejected('meaningRequired');
      }
      return repository.save({ ...input, word, sense });
    },
    async updateWord(original: WordRevision, input: WordDraft) {
      const word = prepareWord(input);
      if (!word.normalizedForm) {
        return rejected('termRequired');
      }
      if (!vocabularyTypes.includes(word.type)) {
        return rejected('invalidValue');
      }
      return repository.updateWord(original, word);
    },
    async saveSense(
      wordId: string,
      input: SenseDraft,
      original?: SenseRevision,
    ) {
      const sense = prepareSense(input);
      return sense.normalizedMeaning
        ? repository.saveSense(wordId, sense, original)
        : rejected('meaningRequired');
    },
    async setStatus(original: WordRevision, status: VocabularyStatus) {
      return vocabularyStatuses.includes(status)
        ? repository.setStatus(original, status)
        : rejected('invalidValue');
    },
    setArchived: repository.setArchived,
    readerVocabulary: repository.readerVocabulary,
  };

  return {
    ...service,
    /** Updates the matching occurrence without replacing meanings used at other offsets. */
    async saveNotedWord(
      source: VocabularySource,
      personalNote: string,
      previousNote?: string | null,
    ) {
      if (!isSingleReaderWord(source.text)) return rejected('invalidSelection');
      const found = await service.find(source.text, 'word');
      if (found.kind === 'left') return found;
      const original = found.value;
      if (original?.archived) return rejected('archived');

      const word = original
        ? { ...original, personalNote }
        : { surfaceForm: source.text, type: 'word' as const, personalNote };
      if (original && original.personalNote !== personalNote) {
        const updated = await service.updateWord(original, word);
        if (updated.kind === 'left') return updated;
      }
      let existingSense = original?.senses.find(
        sense =>
          processor.normalize(sense.meaning) ===
          processor.normalize(personalNote),
      );
      const occurrence = original?.occurrences.find(
        item =>
          item.materialId === source.materialId &&
          item.contentVersion === source.contentVersion &&
          item.segmentId === source.segmentId &&
          item.start === source.start &&
          item.end === source.end,
      );
      const previousNoteSense =
        previousNote && occurrence?.senseId
          ? original?.senses.find(
              sense =>
                sense.id === occurrence.senseId &&
                processor.normalize(sense.meaning) ===
                  processor.normalize(previousNote),
            )
          : undefined;
      if (
        original &&
        previousNoteSense &&
        personalNote.trim() &&
        !existingSense &&
        !original.occurrences.some(
          item =>
            item.id !== occurrence?.id && item.senseId === previousNoteSense.id,
        )
      ) {
        const updatedSense = await service.saveSense(
          original.id,
          { ...previousNoteSense, meaning: personalNote },
          previousNoteSense,
        );
        if (updatedSense.kind === 'left') return updatedSense;
        existingSense = updatedSense.value;
      }
      return service.save({
        source,
        word,
        existingId: original?.id,
        sense: personalNote.trim()
          ? existingSense
            ? { kind: 'existing', id: existingSense.id }
            : {
                kind: 'new',
                draft: {
                  meaning: personalNote,
                  definition: '',
                  example: '',
                  exampleTranslation: '',
                },
              }
          : { kind: 'none' },
      });
    },
    async saveHighlightedSelection(
      source: VocabularySource,
      suggestion: {
        suggestedSense?: SenseDraft;
        phonetic?: string;
        partOfSpeech?: string;
      },
      explanationLanguage: string,
    ) {
      const type = readerWords(source.text).length > 1 ? 'phrase' : 'word';
      const existing = await service.find(source.text, type);
      if (existing.kind === 'left') return existing;
      if (existing.value?.archived) return { kind: 'right' } as const;
      const attached = existing.value?.occurrences.some(
        occurrence =>
          occurrence.segmentId === source.segmentId &&
          occurrence.start === source.start &&
          occurrence.end === source.end &&
          occurrence.senseId !== null,
      );
      if (attached) return { kind: 'right' } as const;

      const draft = suggestion.suggestedSense;
      const existingSense =
        draft &&
        existing.value?.senses.find(
          sense =>
            sense.explanationLanguage === explanationLanguage &&
            processor.normalize(sense.meaning) ===
              processor.normalize(draft.meaning),
        );
      const sense: SenseChoice = existingSense
        ? { kind: 'existing', id: existingSense.id }
        : draft
        ? { kind: 'new', draft }
        : { kind: 'none' };
      return service.save({
        source,
        word: {
          surfaceForm: source.text,
          type,
          personalNote: '',
          phonetic: suggestion.phonetic,
          partOfSpeech: suggestion.partOfSpeech,
        },
        existingId: existing.value?.id,
        sense,
      });
    },
  };
}
