import type { CustomError, ResultState } from '@/core/result-state';
import type {
  ReaderVocabulary,
  SenseDraft,
  SenseRevision,
  VocabularyDetail,
  VocabularyFilter,
  VocabularySense,
  VocabularySource,
  VocabularyStatus,
  VocabularyType,
  WordDraft,
  WordRevision,
  WordSummary,
} from '@/domain/entities/vocabulary/vocabulary';

export type VocabularyError =
  | CustomError
  | {
      code:
        | 'notFound'
        | 'conflict'
        | 'archived'
        | 'staleSource'
        | 'invalidSelection'
        | 'termRequired'
        | 'meaningRequired'
        | 'invalidValue'
        | 'duplicateSense';
    }
  | { code: 'duplicateWord'; existingId: string };
export type VocabularyResult<T> = ResultState<T, VocabularyError>;

export type PreparedWord = WordDraft & { normalizedForm: string };
export type PreparedSense = SenseDraft & { normalizedMeaning: string };
export type SenseChoice =
  | { kind: 'none' }
  | { kind: 'existing'; id: string }
  | {
      kind: 'new';
      draft: SenseDraft;
    };
export type PreparedChoice =
  | Exclude<SenseChoice, { kind: 'new' }>
  | {
      kind: 'new';
      draft: PreparedSense;
    };

export interface VocabularyRepository {
  list(filter: VocabularyFilter): Promise<VocabularyResult<WordSummary[]>>;
  get(id: string): Promise<VocabularyResult<VocabularyDetail>>;
  find(
    normalizedForm: string,
    type: VocabularyType,
  ): Promise<VocabularyResult<VocabularyDetail | null>>;
  save(input: {
    word: PreparedWord;
    existingId?: string;
    sense: PreparedChoice;
    source?: VocabularySource;
  }): Promise<VocabularyResult<string>>;
  updateWord(
    original: WordRevision,
    draft: PreparedWord,
  ): Promise<VocabularyResult<void>>;
  saveSense(
    wordId: string,
    sense: PreparedSense,
    original?: SenseRevision,
  ): Promise<VocabularyResult<VocabularySense>>;
  setStatus(
    original: WordRevision,
    status: VocabularyStatus,
  ): Promise<VocabularyResult<void>>;
  setArchived(
    original: WordRevision,
    archived: boolean,
  ): Promise<VocabularyResult<void>>;
  readerVocabulary(
    materialId: string,
    contentVersion: number,
  ): Promise<VocabularyResult<ReaderVocabulary>>;
}
