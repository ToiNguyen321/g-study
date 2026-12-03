import type {
  ReaderSegment,
  ReaderSelection,
} from '@/domain/entities/reader/reader';
import type {
  ReaderVocabulary,
  VocabularyStatus,
} from '@/domain/entities/vocabulary/vocabulary';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import {
  isExactSelection,
  readerWords,
} from '@/domain/use-cases/reader/selection';

export type VocabularyMark = ReaderSelection & {
  status: VocabularyStatus;
  vocabularyId?: string;
  meaning?: string | null;
};
type Term = ReaderVocabulary['terms'][number] & { wordCount: number };

/** Uses exact normalized word/phrase matches and preserves explicitly saved offsets. */
export function createReaderMarkLookup(evidence: ReaderVocabulary) {
  const terms = new Map<string, Term[]>();
  for (const entry of evidence.terms) {
    const words = readerWords(entry.normalizedForm);
    if (words.length > 0) {
      const first = words[0].text;
      const matches = terms.get(first) ?? [];
      matches.push({ ...entry, wordCount: words.length });
      terms.set(first, matches);
    }
  }
  for (const matches of terms.values()) {
    matches.sort((a, b) => b.wordCount - a.wordCount);
  }
  const occurrences = new Map<string, VocabularyMark[]>();
  for (const item of evidence.occurrences) {
    const marks = occurrences.get(item.segmentId) ?? [];
    marks.push(item);
    occurrences.set(item.segmentId, marks);
  }

  return (segment: ReaderSegment): VocabularyMark[] => {
    const exact = (occurrences.get(segment.id) ?? [])
      .filter(item => isExactSelection(segment.text, item))
      .sort((a, b) => a.start - b.start || b.end - a.end);
    const marks = [...exact];
    if (terms.size === 0) {
      return marks;
    }
    const words = readerWords(segment.text);
    let exactIndex = 0;
    const { normalize } = englishLanguageProcessor;
    for (let index = 0; index < words.length; index++) {
      const word = words[index];
      while (exactIndex < exact.length && exact[exactIndex].end <= word.start) {
        exactIndex++;
      }
      const nextExact = exact[exactIndex];
      for (const term of terms.get(normalize(word.text)) ?? []) {
        const last = words[index + term.wordCount - 1];
        if (!last || (nextExact && nextExact.start < last.end)) {
          continue;
        }
        const text = segment.text.slice(word.start, last.end);
        if (normalize(text) === term.normalizedForm) {
          marks.push({
            start: word.start,
            end: last.end,
            text,
            status: term.status,
            vocabularyId: term.vocabularyId,
          });
          index += term.wordCount - 1;
          break;
        }
      }
    }
    return marks.sort((a, b) => a.start - b.start);
  };
}
