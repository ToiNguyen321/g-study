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
    };
  }

  return {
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
}
