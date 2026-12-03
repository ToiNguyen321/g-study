import type { ReaderSelection } from '@/domain/entities/reader/reader';

/** Finds each occurrence in order with exact UTF-16 offsets in the original sentence. */
export function readerWords(source: string): ReaderSelection[] {
  return Array.from(
    source.matchAll(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu),
    match => ({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
    }),
  );
}

/** Only an entire token is eligible for saving a Reader note as a vocabulary word. */
export function isSingleReaderWord(text: string) {
  return readerWords(text)[0]?.text === text;
}

function splitsSurrogate(source: string, offset: number) {
  const previous = source.charCodeAt(offset - 1);
  const next = source.charCodeAt(offset);
  return (
    previous >= 0xd800 && previous <= 0xdbff && next >= 0xdc00 && next <= 0xdfff
  );
}

export function isExactSelection(source: string, selection: ReaderSelection) {
  const { start, end, text } = selection;
  return (
    Number.isSafeInteger(start) &&
    Number.isSafeInteger(end) &&
    start >= 0 &&
    end > start &&
    end <= source.length &&
    !splitsSurrogate(source, start) &&
    !splitsSurrogate(source, end) &&
    text.trim().length > 0 &&
    source.slice(start, end) === text
  );
}
