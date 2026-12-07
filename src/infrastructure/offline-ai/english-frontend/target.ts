import {
  pronunciationFailure,
  pronunciationMaxTextLength,
  pronunciationMaxResultBytes,
} from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationResult } from '@/domain/entities/pronunciation/pronunciation';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';

import { createEnglishLexical } from './lexical';
import { englishTokens } from './tokenization';
import { nucleus, parsePhone } from './data';
import type { EnglishFrontendData } from './data';
import {
  applyConnectedEnglish,
  applyEnglishWordVariants,
  syllabify,
} from './phonology';
import type { WorkingWord } from './phonology';

export type EnglishTarget = {
  format: 'pronunciada-target';
  version: 1;
  lang: 'en';
  text: string;
  warnings: string[];
  words: {
    text: string;
    char_span: [number, number];
    uncertain: boolean;
    oov: boolean;
    alternatives: never[];
    syllables: {
      text: string;
      stress: number;
      tone: number;
      tone_lexical: number;
      tone_alts: number[];
      phones: {
        ipa: string;
        nucleus: boolean;
        alts: [string, number][];
        tense: number;
        length: string;
      }[];
    }[];
  }[];
};

/** Local EN target port. Limits are GStudy's approved short-sentence path, not
 * truncation. Unknown/failed words reject the request instead of silently scoring
 * only the easy portion of the prompt. Numerical/abbreviation/LTS references are
 * marked uncertain and never converted into confident phone-error classifications.
 * Native equivalence/quality gates remain required before product activation.
 */
export function createEnglishTarget(
  text: string,
  data: EnglishFrontendData,
): PronunciationResult<EnglishTarget> {
  if (!text.trim()) return pronunciationFailure('unsupportedText');
  if (text.length > pronunciationMaxTextLength)
    return pronunciationFailure('tooLong');
  try {
    const lexical = createEnglishLexical(data),
      tokens = englishTokens(text, lexical.lookup);
    if (!tokens?.length) return pronunciationFailure('unsupportedText');
    if (tokens.length > 40) return pronunciationFailure('tooLong');
    const words: WorkingWord[] = [],
      warnings: string[] = [];
    let total = 0;
    for (const token of tokens) {
      const allPhones: string[] = [],
        allProns: string[][][] = [],
        oovItems: string[] = [];
      for (const item of token.items)
        for (const sub of item.split(' ')) {
          const { prons, oov } = lexical.pronounce(sub);
          if (!prons.length) return pronunciationFailure('unsupportedText');
          allPhones.push(...prons[0]);
          allProns.push(prons);
          if (oov) oovItems.push(sub);
        }
      if (!allPhones.length || allPhones.length > 80)
        return pronunciationFailure('unsupportedText');
      total += allPhones.length;
      if (total > 400) return pronunciationFailure('tooLong');
      const phones = allPhones.map(value => {
        const parsed = parsePhone(value);
        return {
          ...parsed,
          nucleus: nucleus(parsed.ipa),
          alts: [] as [string, number][],
        };
      });
      const word: WorkingWord = {
        text: token.text,
        span: token.span,
        items: token.items,
        phones,
        syllables: syllabify(phones, data.onsets),
        oov: !!oovItems.length,
        uncertain: token.uncertain || !!oovItems.length,
      };
      applyEnglishWordVariants(word, allProns.length === 1 ? allProns[0] : []);
      words.push(word);
      warnings.push(...oovItems.map(item => `oov:${item}`));
    }
    applyConnectedEnglish(words);
    const target: EnglishTarget = {
      format: 'pronunciada-target',
      version: 1,
      lang: 'en',
      text,
      warnings,
      words: words.map(word => ({
        text: word.text,
        char_span: word.span,
        uncertain: word.uncertain,
        oov: word.oov,
        alternatives: [],
        syllables: word.syllables.map(syllable => ({
          text: '',
          stress: syllable.stress,
          tone: 0,
          tone_lexical: 0,
          tone_alts: [],
          phones: word.phones
            .slice(syllable.start, syllable.end)
            .map(phone => ({
              ipa: phone.ipa,
              nucleus: phone.nucleus,
              alts: phone.alts,
              tense: -1,
              length: '',
            })),
        })),
      })),
    };
    if (utf8Bytes(JSON.stringify(target)) > pronunciationMaxResultBytes)
      return pronunciationFailure('tooLong');
    return { kind: 'right', value: target };
  } catch {
    return pronunciationFailure('unsupportedText');
  }
}
