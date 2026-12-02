import type { Annotation } from '@/domain/entities/reader/reader';
import type { VocabularyMark } from '@/domain/use-cases/vocabulary/reader-marks';

export function textRuns(
  text: string,
  annotations: readonly Annotation[],
  vocabulary: readonly VocabularyMark[],
) {
  const events = new Map<number, number>([
    [0, 0],
    [text.length, 0],
  ]);
  for (const item of annotations) {
    events.set(item.start, (events.get(item.start) ?? 0) + 1);
    events.set(item.end, (events.get(item.end) ?? 0) - 1);
  }
  const offsets = [
    ...new Set([
      ...events.keys(),
      ...vocabulary.flatMap(mark => [mark.start, mark.end]),
    ]),
  ].sort((a, b) => a - b);
  let active = 0;
  let markIndex = 0;
  return offsets.slice(0, -1).map((start, index) => {
    const end = offsets[index + 1];
    active += events.get(start) ?? 0;
    while (
      markIndex < vocabulary.length &&
      vocabulary[markIndex].end <= start
    ) {
      markIndex++;
    }
    const mark = vocabulary[markIndex];
    return {
      start,
      end,
      text: text.slice(start, end),
      annotated: active > 0,
      status: mark && mark.start <= start ? mark.status : undefined,
    };
  });
}

/** Keeps each note on the token containing its UTF-16 start, including repeated words. */
export function annotatedLines(
  text: string,
  notes: readonly Annotation[],
  runs: ReturnType<typeof textRuns>,
) {
  const ordered = [...notes].sort(
    (a, b) => a.start - b.start || a.end - b.end || a.id.localeCompare(b.id),
  );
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
    const tokenNotes: string[] = [];
    while (noteIndex < ordered.length && ordered[noteIndex].start < end) {
      const note = ordered[noteIndex++].note;
      if (note) tokenNotes.push(note);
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
      notes: tokenNotes,
      runs: tokenRuns,
    });
  }
  return lines;
}
