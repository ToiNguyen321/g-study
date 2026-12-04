import type { CustomError, ResultState } from '@/core/result-state';
import type {
  Annotation,
  HighlightColor,
  NewAnnotation,
  ReaderDocument,
  ReaderLocation,
  ReadingFontSize,
  ReadingLineSpacing,
} from '@/domain/entities/reader/reader';

import type { SenseDraft } from '@/domain/entities/vocabulary/vocabulary';

export type HighlightedVocabularySuggestion = {
  suggestedSense?: SenseDraft;
  phonetic?: string;
  partOfSpeech?: string;
};

export type AnnotationVocabularyOptions =
  | HighlightedVocabularySuggestion
  | { saveWordNote: true; previousNote?: string | null };

export type ReaderError =
  | CustomError
  | {
      code:
        | 'notFound'
        | 'archived'
        | 'stale'
        | 'conflict'
        | 'invalidSelection'
        | 'noteRequired'
        | 'vocabularyArchived';
    };
export type ReaderResult<T> = ResultState<T, ReaderError>;

export interface ReaderRepository {
  setReadingFontSize(size: ReadingFontSize): Promise<ReaderResult<void>>;
  setReadingLineSpacing(
    spacing: ReadingLineSpacing,
  ): Promise<ReaderResult<void>>;
  read(id: string): Promise<ReaderResult<ReaderDocument>>;
  setProgress(location: ReaderLocation): Promise<ReaderResult<void>>;
  addAnnotation(
    annotation: NewAnnotation,
    vocabulary?: AnnotationVocabularyOptions,
  ): Promise<ReaderResult<Annotation>>;
  updateAnnotation(
    original: Annotation,
    note: string | null,
    color?: HighlightColor,
    vocabulary?: { saveWordNote: true },
  ): Promise<ReaderResult<Annotation>>;
  deleteAnnotation(original: Annotation): Promise<ReaderResult<void>>;
}
