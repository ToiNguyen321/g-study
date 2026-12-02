import type {
  Annotation,
  NewAnnotation,
} from '@/domain/entities/reader/reader';
import type {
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
    ): Promise<ReaderResult<Annotation>> {
      const note =
        annotation.kind === 'note' ? annotation.note?.trim() ?? '' : null;
      if (note === '') {
        return Promise.resolve({
          kind: 'left',
          error: { code: 'noteRequired' },
        });
      }
      return repository.addAnnotation({ ...annotation, note });
    },
    updateAnnotation(
      original: Annotation,
      text: string,
    ): Promise<ReaderResult<Annotation>> {
      const note = text.trim();
      if (note.length === 0) {
        return Promise.resolve({
          kind: 'left',
          error: { code: 'noteRequired' },
        });
      }
      return repository.updateAnnotation(original, note);
    },
    deleteAnnotation: repository.deleteAnnotation,
  };
}
