import type { ResultState } from '@/core/result-state';
import type { AiFailureCode, AiResponse } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  LanguagePair,
  SegmentTranslation,
  TranslationAssessment,
  TranslationAttempt,
  TranslationDirection,
  TranslationHistoryItem,
  TranslationProvenance,
  TranslationResultSnapshot,
} from '@/domain/entities/translation/translation';

export type TranslationError =
  | {
      code:
        | 'storage'
        | 'notFound'
        | 'archived'
        | 'stale'
        | 'conflict'
        | 'missingTranslation'
        | 'required'
        | 'tooLong';
    }
  | { code: 'ai'; reason: AiFailureCode };
export type TranslationResult<T> = ResultState<T, TranslationError>;

export type TranslationDraft = ReaderLocation &
  TranslationProvenance & {
    text: string;
    original: Pick<SegmentTranslation, 'id' | 'revision'> | null;
  };

export type SaveTranslation = TranslationDraft & LanguagePair;

export interface TranslationRepository {
  list(
    location: Omit<ReaderLocation, 'segmentId'>,
    pair: LanguagePair,
  ): Promise<TranslationResult<SegmentTranslation[]>>;
  save(input: SaveTranslation): Promise<TranslationResult<SegmentTranslation>>;
  open(
    location: ReaderLocation,
    forward: LanguagePair,
    direction: TranslationDirection,
    repeat: boolean,
  ): Promise<TranslationResult<TranslationAttempt>>;
  writeAttempt(
    attempt: TranslationAttempt,
    answer: string,
    submit: boolean,
  ): Promise<TranslationResult<TranslationAttempt>>;
  history(
    materialId: string,
    offset: number,
    limit: number,
  ): Promise<
    TranslationResult<{ items: TranslationHistoryItem[]; hasMore: boolean }>
  >;
  readResult(
    attemptId: string,
  ): Promise<TranslationResult<TranslationResultSnapshot>>;
  appendAssessment(
    attemptId: string,
    response: AiResponse<'assessTranslation'>,
  ): Promise<TranslationResult<TranslationAssessment>>;
}
