import type { LanguageProcessor, TextSegment } from './language-processor';

const titles = new Set(['mr', 'mrs', 'ms', 'dr', 'prof', 'sr', 'jr', 'st']);
const continuations = new Set(['e.g', 'i.e', 'vs', 'fig', 'no', 'dept']);
const space = /\s/u;
const lineBreak = /[\n\r\u2028\u2029]/u;
const sentenceEnd = /[.!?…。！？]/u;
const closingPunctuation = /["'’”»\])}]/u;

function isAbbreviation(source: string, sentenceStart: number, dot: number) {
  let nextIndex = dot + 1;
  while (
    nextIndex < source.length &&
    space.test(source[nextIndex]) &&
    !lineBreak.test(source[nextIndex])
  ) {
    nextIndex++;
  }
  if (
    nextIndex === dot + 1 ||
    nextIndex >= source.length ||
    lineBreak.test(source[nextIndex])
  ) {
    return false;
  }

  const before = source.slice(Math.max(sentenceStart, dot - 16), dot);
  const token = before.match(/[a-z]+(?:\.[a-z]+)*$/i)?.[0]?.toLowerCase();
  if (token === undefined) {
    return false;
  }

  const next = source[nextIndex];
  return (
    (titles.has(token) && /\p{L}/u.test(next)) ||
    continuations.has(token) ||
    (token === 'etc' && /\p{Ll}/u.test(next)) ||
    (/^[a-z]$/i.test(token) && /\p{Lu}/u.test(next)) ||
    (/^[a-z](\.[a-z])+$/i.test(token) && /\p{Ll}/u.test(next))
  );
}

function splitSentences(source: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let start = 0;

  function emit(end: number) {
    while (start < end && space.test(source[start])) {
      start++;
    }
    while (end > start && space.test(source[end - 1])) {
      end--;
    }
    if (start < end) {
      segments.push({ start, end, text: source.slice(start, end) });
    }
  }

  for (let index = 0; index < source.length; index++) {
    const character = source[index];
    if (lineBreak.test(character)) {
      emit(index);
      start = index + 1;
      continue;
    }
    if (!sentenceEnd.test(character)) {
      continue;
    }
    if (character === '.' && isAbbreviation(source, start, index)) {
      continue;
    }

    let end = index + 1;
    while (
      end < source.length &&
      (sentenceEnd.test(source[end]) || closingPunctuation.test(source[end]))
    ) {
      end++;
    }
    if (end === source.length || space.test(source[end])) {
      emit(end);
      start = end;
    }
    index = end - 1;
  }
  emit(source.length);
  return segments;
}

/** English sentence segmentation for MVP1. Source ranges are never normalized. */
export const englishLanguageProcessor: LanguageProcessor = {
  splitSentences,
  normalize: text =>
    text
      .normalize('NFC')
      .trim()
      .replace(/\s+/gu, ' ')
      .toLocaleLowerCase('en-US'),
};
