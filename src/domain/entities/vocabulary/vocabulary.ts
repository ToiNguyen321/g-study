import type {
  ReaderLocation,
  ReaderSelection,
} from '@/domain/entities/reader/reader';

export const vocabularyTypes = ['word', 'phrase', 'idiom'] as const;
export const vocabularyStatuses = [
  'new',
  'learning',
  'familiar',
  'mastered',
] as const;
export type VocabularyType = (typeof vocabularyTypes)[number];
export type VocabularyStatus = (typeof vocabularyStatuses)[number];
export type VocabularySource = ReaderLocation & ReaderSelection;

export type WordDraft = {
  surfaceForm: string;
  type: VocabularyType;
  personalNote: string;
  lemma?: string;
  phonetic?: string;
  partOfSpeech?: string;
};

export type SenseDraft = {
  sourceAttribution?: string;
  meaning: string;
  definition: string;
  example: string;
  exampleTranslation: string;
};

export type VocabularySense = SenseDraft & {
  id: string;
  revision: number;
  explanationLanguage: string;
};

export type VocabularyOccurrence = VocabularySource & {
  id: string;
  senseId: string | null;
  contextSnapshot: string;
  materialTitle: string;
  currentSource: boolean;
};

export type WordSummary = Pick<WordDraft, 'surfaceForm' | 'type'> & {
  id: string;
  revision: number;
  archived: boolean;
  status: VocabularyStatus;
  firstMeaning: string | null;
  senseCount: number;
};

export type VocabularyDetail = WordSummary &
  WordDraft & {
    senses: VocabularySense[];
    occurrences: VocabularyOccurrence[];
    nextDueAt: string | null;
  };

export type WordRevision = Pick<WordSummary, 'id' | 'revision'>;
export type SenseRevision = Pick<VocabularySense, 'id' | 'revision'>;

export type VocabularyFilter = {
  query: string;
  archived: boolean;
  status?: VocabularyStatus;
  materialId?: string;
};

/** Saved occurrences from one material/content version; word identity alone never creates a Reader mark. */
export type ReaderVocabulary = {
  occurrences: (ReaderSelection & {
    segmentId: string;
    status: VocabularyStatus;
    vocabularyId?: string;
    meaning?: string | null;
  })[];
};
