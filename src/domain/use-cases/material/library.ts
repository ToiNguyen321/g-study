import type { ResultState } from '@/core/result-state';
import type {
  Material,
  MaterialDraft,
  MaterialFilter,
} from '@/domain/entities/material/material';
import type {
  MaterialRepository,
  MaterialRepositoryError,
} from '@/domain/repositories/material-repository';
import type { LanguageProcessor } from '@/domain/services/language-processor';

const titleLimit = 120;
const sourceLimit = 30_000;
type ValidationReason =
  | 'titleRequired'
  | 'titleLength'
  | 'sourceRequired'
  | 'sourceLength';
export type LibraryError =
  | MaterialRepositoryError
  | { code: 'validation'; reason: ValidationReason }
  | { code: 'sourceConfirmationRequired' };
export type LibraryService = ReturnType<typeof createLibrary>;

/** Validates drafts and computes a new sentence graph only when the source changes. */
export function createLibrary(
  repository: MaterialRepository,
  processor: LanguageProcessor,
) {
  return {
    list: (filter: MaterialFilter) =>
      repository.list({ ...filter, query: processor.normalize(filter.query) }),
    get: (id: string) => repository.get(id),
    remove: repository.remove,
    setArchived: (...args: Parameters<MaterialRepository['setArchived']>) =>
      repository.setArchived(...args),
    async save(
      input: MaterialDraft,
      original: Material | null,
      confirmSourceChange = false,
    ): Promise<ResultState<Material, LibraryError>> {
      const title = input.title.trim();
      let invalid: ValidationReason | undefined;
      if (title.length === 0) {
        invalid = 'titleRequired';
      } else if (title.length > titleLimit) {
        invalid = 'titleLength';
      } else if (input.sourceText.trim().length === 0) {
        invalid = 'sourceRequired';
      } else if (input.sourceText.length > sourceLimit) {
        invalid = 'sourceLength';
      }
      if (invalid !== undefined) {
        return { kind: 'left', error: { code: 'validation', reason: invalid } };
      }
      const sourceChanged =
        original === null || input.sourceText !== original.sourceText;
      if (original !== null && sourceChanged && !confirmSourceChange) {
        return { kind: 'left', error: { code: 'sourceConfirmationRequired' } };
      }
      const tagNames = new Map<string, string>();
      for (const tag of input.tags) {
        const normalized = processor.normalize(tag);
        if (normalized.length > 0 && !tagNames.has(normalized)) {
          tagNames.set(normalized, tag.trim());
        }
      }
      const draft = {
        title,
        sourceText: input.sourceText,
        tags: [...tagNames.values()],
        searchTitle: processor.normalize(title),
        searchTags: [...tagNames.keys()].join('\n'),
      };
      if (original === null) {
        return repository.create(
          draft,
          processor.splitSentences(draft.sourceText),
        );
      }
      return repository.update({
        original,
        draft,
        segments: sourceChanged
          ? processor.splitSentences(draft.sourceText)
          : null,
      });
    },
  };
}
