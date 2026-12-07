import { nucleus, parsePhone, rewrite, rules, validPhone } from './data';
import type { EnglishFrontendData } from './data';

const weak = new Map(Object.entries(rules.WEAK));
const elided = new Map(Object.entries(rules.ELIDED));
const voiceless = new Set(rules.VOICELESS);
const ladder = [
  [3, 3],
  [2, 3],
  [2, 2],
  [1, 2],
  [1, 1],
  [0, 1],
  [0, 0],
];

/** Mirrors the pinned English lookup/letter-context fallback. Returns original
 * stressed phone tokens; convention rewriting happens after lookup. No cache
 * retains user prompts between jobs.
 */
export function createEnglishLexical(data: EnglishFrontendData) {
  const base = (word: string) =>
    data.lexicon.get(word)?.map(pron => [...pron]) ?? null;
  const past = (phones: string[]) => {
    const last = parsePhone(phones[phones.length - 1]).ipa;
    return [
      ...phones,
      ...(last === 't' || last === 'd'
        ? ['ɪ', 'd']
        : voiceless.has(last)
        ? ['t']
        : ['d']),
    ];
  };
  function elidedEd(stem: string): string[] | null {
    if (stem.length < 2) return null;
    const full = base(`${stem}ed`);
    if (full) {
      if ('td'.includes(stem.slice(-1))) return full[0];
      const short = full.filter(
        pron =>
          !(
            pron.length > 2 &&
            parsePhone(pron[pron.length - 1]).ipa === 'd' &&
            ['ɪ', 'ə'].includes(parsePhone(pron[pron.length - 2]).ipa)
          ),
      );
      if (short.length) return short[0];
    }
    const candidates = [
      stem,
      `${stem}e`,
      ...(stem.length > 3 && stem.slice(-1) === stem.slice(-2, -1)
        ? [stem.slice(0, -1)]
        : []),
    ];
    for (const candidate of candidates) {
      const found = base(candidate);
      if (found) return past(found[0]);
    }
    for (const [prefix, phones] of rules.PREFIXES) {
      if (stem.startsWith(prefix) && stem.length - prefix.length >= 3) {
        const found = elidedEd(stem.slice(prefix.length));
        if (found) return [...phones.split(' '), ...found];
      }
    }
    return null;
  }
  function lookup(word: string): string[][] | null {
    const modal = weak.get(word)?.[0]?.[0];
    if (typeof modal === 'string') return [modal.split(' ')];
    let result = base(word);
    const oldSpelling = elided.get(word);
    if (!result && oldSpelling) result = [oldSpelling.split(' ')];
    if (!result && word.endsWith("'d") && word.length > 3) {
      const found = elidedEd(word.slice(0, -2));
      if (found) result = [found];
    }
    if (!result && word.endsWith("e'er") && word.length > 6) {
      const found = base(word.slice(0, -4));
      if (found) result = [[...found[0], 'ɛ2', 'ɹ']];
    }
    if (
      !result &&
      word.replace(/^'+|'+$/g, '').includes("'") &&
      !word.endsWith("'s") &&
      !word.endsWith("'d") &&
      word.split("'").length === 2
    ) {
      for (const vowel of 'eoaiu') {
        const found = base(word.replace("'", vowel));
        if (found) {
          result = [found[0]];
          break;
        }
      }
    }
    if (!result && word.endsWith("'s") && word.length > 2) {
      const found = base(word.slice(0, -2));
      if (found) {
        const last = parsePhone(found[0][found[0].length - 1]).ipa;
        result = [
          [
            ...found[0],
            ...(['s', 'z', 'ʃ', 'ʒ', 'tʃ', 'dʒ'].includes(last)
              ? ['ɪ', 'z']
              : ['p', 't', 'k', 'f', 'θ'].includes(last)
              ? ['s']
              : ['z']),
          ],
        ];
      }
    }
    if (!result && word.endsWith("'") && word.length > 1)
      result = base(word.slice(0, -1));
    return result;
  }
  function lts(word: string): string[] {
    const padded = Array.from(`^${word}$`),
      out: string[] = [];
    for (let index = 1; index < padded.length - 1; index++) {
      for (const [before, after] of ladder) {
        const key = `${padded
          .slice(Math.max(0, index - before), index)
          .join('')}|${padded[index]}|${padded
          .slice(index + 1, index + 1 + after)
          .join('')}`;
        const found = data.lts.get(key);
        if (found !== undefined) {
          if (found) out.push(...found.split('_'));
          break;
        }
      }
    }
    return out;
  }
  function pronounce(word: string): { prons: string[][]; oov: boolean } {
    let prons = lookup(word);
    if (!prons && !word.endsWith("'d")) {
      for (const separator of ['-', "'"]) {
        if (!word.includes(separator)) continue;
        const parts = word.split(separator).filter(Boolean).map(lookup);
        if (parts.every(part => part !== null))
          prons = [parts.flatMap(part => part?.[0] ?? [])];
        break;
      }
    }
    if (
      !prons &&
      word.startsWith('ae') &&
      word.length > 5 &&
      !word.includes("'")
    ) {
      const found = base(word.slice(1));
      if (found) prons = [found[0]];
    }
    // The English base uses split_min_len=99; number expansions can also reach
    // this branch. Hyphenated number words are handled by lookup_compound above.
    if (!prons && word.length >= 99) {
      const best: (string[] | null)[] = Array.from(
        { length: word.length + 1 },
        () => null,
      );
      best[0] = [];
      for (let start = 0; start < word.length; start++) {
        const previous = best[start];
        if (!previous) continue;
        for (let end = start + 3; end <= word.length; end++)
          if (data.lexicon.has(word.slice(start, end))) {
            const candidate = [...previous, word.slice(start, end)];
            if (
              !best[end] ||
              candidate.length < (best[end]?.length ?? Infinity)
            )
              best[end] = candidate;
          }
      }
      const pieces = best[word.length];
      if (pieces && pieces.length >= 2)
        prons = [
          pieces.flatMap((piece, index) =>
            (lookup(piece)?.[0] ?? []).map(phone => {
              const parsed = parsePhone(phone);
              return (
                parsed.ipa +
                (parsed.stress === null
                  ? ''
                  : parsed.stress === 1 && index < pieces.length - 1
                  ? 2
                  : parsed.stress)
              );
            }),
          ),
        ];
    }
    if (prons) return { prons: prons.map(rewrite), oov: false };
    let phones =
      word.endsWith("'d") && word.length > 4
        ? lts(word.slice(0, -2).replace(/'/g, ''))
        : lts(word);
    if (word.endsWith("'d") && word.length > 4 && phones.length)
      phones = past(phones);
    phones = phones.filter(phone => phone && validPhone(parsePhone(phone).ipa));
    const nuclei = phones.flatMap((phone, index) =>
      nucleus(parsePhone(phone).ipa) ? [index] : [],
    );
    const primary = nuclei.filter(index => phones[index].endsWith('1'));
    if (nuclei.length && !primary.length)
      phones[nuclei[0]] = `${parsePhone(phones[nuclei[0]]).ipa}1`;
    for (const index of primary.slice(1))
      phones[index] = `${parsePhone(phones[index]).ipa}2`;
    return { prons: phones.length ? [rewrite(phones)] : [], oov: true };
  }
  return { lookup, pronounce };
}
