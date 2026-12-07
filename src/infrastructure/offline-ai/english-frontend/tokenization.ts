import { normalizeWord, rules } from './data';
import { englishNumberWords } from './numbers';

export type EnglishToken = {
  text: string;
  span: [number, number];
  items: string[];
  uncertain: boolean;
};
const abbrev = new Map(Object.entries(rules.abbrev));
const letters = new Map(Object.entries(rules.LETTERS));
const symbols = new Map(Object.entries(rules.symbols));

// Unicode property escapes preserve the upstream letter/mark semantics. Offsets
// from JS regex are explicitly converted to code points for the C++ target.
const letter = '[\\p{L}]';
const wordPattern = `${letter}[\\u0300-\\u036f]*(?:(?:['’ʼ\x60´]|[-‐‑]|\\.(?=${letter}\\.))?${letter}[\\u0300-\\u036f]*)*['’ʼ\x60´]?\\.?`;
const tokenPattern = `(?<num>\\d+(?:[,.]\\d{3})+(?:[.,]\\d+)?(?!\\d)|\\d+(?:[.,]\\d+)?)(?<ord>(?:st|nd|rd|th|s|'s)(?!${letter}))?|(?<word>${wordPattern})|(?<sym>[%&$€£+=@§°])`;

/** Expands tokens without changing the submitted text or losing repeated spans. */
export function englishTokens(
  text: string,
  lookup: (word: string) => string[][] | null,
): EnglishToken[] | null {
  const tokens: EnglishToken[] = [];
  const regex = new RegExp(tokenPattern, 'gu');
  let matched: RegExpExecArray | null;
  while ((matched = regex.exec(text))) {
    const groups = matched.groups;
    if (!groups) return null;
    let original = matched[0],
      end = matched.index + original.length;
    let items: string[] | null;
    let uncertain = false;
    if (groups.num !== undefined) {
      items = englishNumberWords(groups.num, groups.ord ?? '');
      uncertain = true;
    } else if (groups.sym !== undefined) {
      items = symbols.get(original)?.split(' ') ?? null;
    } else {
      if (original.endsWith('.')) {
        const core = original.slice(0, -1);
        if (
          !core.includes('.') &&
          Array.from(core).length !== 1 &&
          !abbrev.has(core.toLowerCase())
        ) {
          original = core;
          end--;
        }
      }
      const low = normalizeWord(original.replace(/\.+$/, ''));
      const expanded = abbrev.get(low);
      const bare = original.replace(/\./g, '');
      if (expanded && (original.endsWith('.') || !lookup(low))) {
        items = expanded.split(' ');
        uncertain = true;
      } else if (
        Array.from(bare).length >= 2 &&
        Array.from(bare).length <= 6 &&
        /^\p{Lu}+$/u.test(bare) &&
        (original.includes('.') || !lookup(low))
      ) {
        items = Array.from(bare).map(
          character =>
            letters.get(character.toLowerCase()) ?? character.toLowerCase(),
        );
        uncertain = true;
      } else items = [low];
    }
    if (!items) return null;
    tokens.push({
      text: original,
      span: [
        Array.from(text.slice(0, matched.index)).length,
        Array.from(text.slice(0, end)).length,
      ],
      items,
      uncertain,
    });
  }
  return tokens;
}
