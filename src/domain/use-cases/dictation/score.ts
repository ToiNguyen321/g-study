import {
  dictationFailure,
  dictationTextLimit,
  dictationTokenLimit,
} from '@/domain/entities/dictation/dictation';
import type {
  DictationEdit,
  DictationResult,
  DictationScore,
} from '@/domain/entities/dictation/dictation';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';

function tokens(text: string) {
  return (
    englishLanguageProcessor
      .normalize(text)
      .replace(/[‘’ʼ]/gu, "'")
      .match(
        /[\p{L}\p{N}][\p{L}\p{N}\p{M}]*(?:'[\p{L}\p{N}][\p{L}\p{N}\p{M}]*)*/gu,
      ) ?? []
  );
}

/** Computes Levenshtein distance and a stable edit script over normalized words. */
export function scoreDictation(
  reference: string,
  answer: string,
): DictationResult<DictationScore> {
  if (
    reference.length > dictationTextLimit ||
    answer.length > dictationTextLimit
  ) {
    return dictationFailure('tooLong');
  }
  const expected = tokens(reference);
  const actual = tokens(answer);
  if (expected.length === 0) return dictationFailure('emptyReference');
  if (
    expected.length > dictationTokenLimit ||
    actual.length > dictationTokenLimit
  ) {
    return dictationFailure('tooLong');
  }

  const width = actual.length + 1;
  const table = new Uint16Array((expected.length + 1) * width);
  for (let i = 0; i <= expected.length; i++) table[i * width] = i;
  for (let j = 0; j < width; j++) table[j] = j;

  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= actual.length; j++) {
      const index = i * width + j;
      const cost = expected[i - 1] === actual[j - 1] ? 0 : 1;
      table[index] = Math.min(
        table[index - width] + 1,
        table[index - 1] + 1,
        table[index - width - 1] + cost,
      );
    }
  }

  const edits: DictationEdit[] = [];
  let i = expected.length;
  let j = actual.length;
  const distance = table[i * width + j];
  while (i > 0 || j > 0) {
    const index = i * width + j;
    if (i > 0 && j > 0) {
      const same = expected[i - 1] === actual[j - 1];
      if (table[index] === table[index - width - 1] + (same ? 0 : 1)) {
        if (!same)
          edits.push({
            kind: 'replacement',
            expected: expected[i - 1],
            actual: actual[j - 1],
          });
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && table[index] === table[index - width] + 1) {
      edits.push({ kind: 'missing', expected: expected[--i] });
    } else {
      edits.push({ kind: 'extra', actual: actual[--j] });
    }
  }

  return {
    kind: 'right',
    value: {
      score: Math.round(Math.max(0, 100 * (1 - distance / expected.length))),
      distance,
      referenceTokens: expected.length,
      edits: edits.reverse(),
    },
  };
}
