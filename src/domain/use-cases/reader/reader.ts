import {
  defaultHighlightColor,
  isHighlightColor,
} from '@/domain/entities/reader/reader';
import type {
  Annotation,
  HighlightColor,
  NewAnnotation,
} from '@/domain/entities/reader/reader';
import type {
  HighlightedVocabularySuggestion,
  ReaderRepository,
  ReaderResult,
} from '@/domain/repositories/reader-repository';

export type ReaderService = ReturnType<typeof createReader>;

export function createReader(repository: ReaderRepository) {
  return {
    read: repository.read,
    setReadingFontSize: repository.setReadingFontSize,
    setReadingLineSpacing: repository.setReadingLineSpacing,
    setProgress: repository.setProgress,
    addAnnotation(
      annotation: NewAnnotation,
      highlightedVocabulary?: HighlightedVocabularySuggestion,
    ): Promise<ReaderResult<Annotation>> {
      const note =
        annotation.kind === 'note' ? annotation.note?.trim() ?? '' : null;
      if (note === '') {
        return Promise.resolve({
          kind: 'left',
          error: { code: 'noteRequired' },
        });
      }
      const color = isHighlightColor(annotation.color)
        ? annotation.color
        : defaultHighlightColor;
      return repository.addAnnotation(
        { ...annotation, note, color },
        highlightedVocabulary,
      );
    },
    updateAnnotation(
      original: Annotation,
      text: string | null,
      color?: HighlightColor,
    ): Promise<ReaderResult<Annotation>> {
      const resolvedColor = isHighlightColor(color) ? color : original.color;
      const trimmed = text === null ? '' : text.trim();
      if (original.kind === 'highlight' && trimmed.length === 0) {
        return repository.updateAnnotation(original, null, resolvedColor);
      }
      if (trimmed.length === 0) {
        return Promise.resolve({
          kind: 'left',
          error: { code: 'noteRequired' },
        });
      }
      return repository.updateAnnotation(original, trimmed, resolvedColor);
    },
    deleteAnnotation: repository.deleteAnnotation,
  };
}
