import type {
  Annotation,
  HighlightColor,
} from '@/domain/entities/reader/reader';
import type { VocabularyMark } from '@/domain/use-cases/vocabulary/reader-marks';

/** Keep personal notes as the only gloss where their range overlaps a saved meaning. */
export function visibleVocabularyGlosses(
  annotations: readonly Annotation[],
  vocabulary: readonly VocabularyMark[],
) {
  const notes = annotations.filter(item => item.note?.trim());
  return vocabulary.filter(
    mark =>
      mark.meaning?.trim() &&
      !notes.some(note => note.start < mark.end && mark.start < note.end),
  );
}

export function textRuns(
  text: string,
  annotations: readonly Annotation[],
  vocabulary: readonly VocabularyMark[],
) {
  const boundaries = new Set<number>([0, text.length]);
  for (const item of annotations) {
    boundaries.add(item.start);
    boundaries.add(item.end);
  }
  for (const mark of vocabulary) {
    boundaries.add(mark.start);
    boundaries.add(mark.end);
  }
  const offsets = [...boundaries].sort((a, b) => a - b);
  let markIndex = 0;

  return offsets.slice(0, -1).map((start, index) => {
    const end = offsets[index + 1];
    while (
      markIndex < vocabulary.length &&
      vocabulary[markIndex].end <= start
    ) {
      markIndex++;
    }
    const mark = vocabulary[markIndex];
    let highlightColor: HighlightColor | undefined;
    let hasNote = false;
    for (const item of annotations) {
      if (item.start <= start && item.end >= end) {
        highlightColor = item.color;
        if (item.note) {
          hasNote = true;
        }
      }
    }
    return {
      start,
      end,
      text: text.slice(start, end),
      annotated: highlightColor !== undefined,
      highlightColor,
      hasNote,
      status: mark && mark.start <= start ? mark.status : undefined,
    };
  });
}

/** Keeps each note on the token containing its UTF-16 start, including repeated words. */
export function annotatedLines(
  text: string,
  notes: readonly Pick<Annotation, 'start' | 'end' | 'note'>[],
  runs: ReturnType<typeof textRuns>,
) {
  const ordered = [...notes].sort((a, b) => a.start - b.start || a.end - b.end);
  let noteIndex = 0;
  let runIndex = 0;
  const lines: {
    start: number;
    tokens: {
      start: number;
      notes: string[];
      runs: ReturnType<typeof textRuns>;
    }[];
  }[] = [{ start: 0, tokens: [] }];

  for (const match of text.matchAll(
    /[^\s]+[^\S\r\n]*|[^\S\r\n]+|\r\n|\r|\n/gu,
  )) {
    const start = match.index;
    const end = start + match[0].length;
    if (/^[\r\n]/.test(match[0])) {
      lines.push({ start: end, tokens: [] });
      continue;
    }
    const tokenNotes = new Set<string>();
    while (noteIndex < ordered.length && ordered[noteIndex].start < end) {
      const note = ordered[noteIndex++].note;
      if (note) tokenNotes.add(note);
    }
    const tokenRuns: ReturnType<typeof textRuns> = [];
    while (runIndex < runs.length && runs[runIndex].start < end) {
      const run = runs[runIndex];
      const from = Math.max(start, run.start);
      const to = Math.min(end, run.end);
      if (from < to) {
        tokenRuns.push({
          ...run,
          start: from,
          end: to,
          text: text.slice(from, to),
        });
      }
      if (run.end > end) break;
      runIndex++;
    }
    lines[lines.length - 1].tokens.push({
      start,
      notes: [...tokenNotes],
      runs: tokenRuns,
    });
  }
  return lines;
}
