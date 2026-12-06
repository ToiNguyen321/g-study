import type {
  ReaderSegment,
  ReaderSelection,
} from '@/domain/entities/reader/reader';
import type {
  ReaderVocabulary,
  VocabularyStatus,
} from '@/domain/entities/vocabulary/vocabulary';
import { isExactSelection } from '@/domain/use-cases/reader/selection';

export type VocabularyMark = ReaderSelection & {
  status: VocabularyStatus;
  vocabularyId?: string;
  meaning?: string | null;
};
/** Marks only saved segment/range occurrences, preserving their linked meaning.
 * The repository scopes evidence to the current material/version. Matching text
 * at another position, even in the same sentence, is not evidence of a saved mark.
 */
export function createReaderMarkLookup(evidence: ReaderVocabulary) {
  const occurrences = new Map<string, VocabularyMark[]>();
  for (const item of evidence.occurrences) {
    const marks = occurrences.get(item.segmentId) ?? [];
    marks.push(item);
    occurrences.set(item.segmentId, marks);
  }

  return (segment: ReaderSegment): VocabularyMark[] => {
    return (occurrences.get(segment.id) ?? [])
      .filter(item => isExactSelection(segment.text, item))
      .sort((a, b) => a.start - b.start || b.end - a.end);
  };
}
