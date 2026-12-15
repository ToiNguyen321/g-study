import rules from '@/assets/pronunciation/en-rules.json';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';

export { rules };
export const commonPrior = Math.log(0.5);
export const mediumPrior = Math.log(0.25);
export const lowPrior = Math.log(0.1);
export const vowels = new Set(Array.from('aeiouyæøœɐɑɒɔɘəɛɜɞɤɨɪɯɵɶʉʊʌʏ'));
const symbols = new Set(rules.symbolsInventory);
const modifiers = new Set(Array.from('ʰʲʷʼː˞ˠˤ̴̥̩̪̺̃̚'));
export const nucleus = (ipa: string) =>
  !!ipa && (vowels.has(Array.from(ipa)[0]) || ipa.includes('̩'));
export const validPhone = (ipa: string) =>
  !!ipa &&
  Array.from(ipa).every(value => symbols.has(value)) &&
  !modifiers.has(Array.from(ipa)[0]);
export const parsePhone = (value: string) => ({
  ipa: value.replace(/[012]$/, ''),
  stress: /[012]$/.test(value) ? Number(value.slice(-1)) : null,
});
export const normalizeWord = (value: string) =>
  value
    .replace(/[’ʼ`´]/g, "'")
    .replace(/[‐‑]/g, '-')
    .normalize('NFC')
    .toLowerCase()
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe');

export type EnglishFrontendData = {
  lexicon: ReadonlyMap<string, string[][]>;
  lts: ReadonlyMap<string, string>;
  onsets: ReadonlySet<string>;
};

/** Reads only checksum-verified prepared TSV data. Loading belongs inside the
 * inference lease; release the data with the worker, never at app startup. Bounds
 * prevent a malformed pack turning a short prompt into unbounded parsing work.
 */
export function parseEnglishFrontendData(
  lexicon: string,
  lts: string,
): EnglishFrontendData {
  if (utf8Bytes(lexicon) > 8 * 1024 * 1024 || utf8Bytes(lts) > 1024 * 1024)
    throw new Error('Invalid frontend data size');
  // A phone including its stress suffix has the same validity everywhere
  // in this parse. Keep the set local and bounded even for malformed input.
  const accepted = new Set<string>();
  const acceptedPhone = (phone: string) => {
    if (accepted.has(phone)) return true;
    if (!validPhone(parsePhone(phone).ipa)) return false;
    if (accepted.size < 512) accepted.add(phone);
    return true;
  };
  const words = new Map<string, string[][]>();
  const table = new Map<string, string>();
  const onsets = new Set<string>();
  for (const line of lexicon.split('\n')) {
    if (!line) continue;
    const [key, ...values] = line.split('\t');
    if (key === '#onsets') {
      for (const onset of values.join('\t').split(' ')) {
        onsets.add(onset);
        onsets.add(rewrite(onset.split('+')).join('+'));
      }
      continue;
    }
    if (key.startsWith('#')) continue;
    const prons = values.map(value => value.split(' '));
    if (
      words.has(key) ||
      key.length > 200 ||
      !prons.length ||
      prons.length > 32 ||
      prons.some(
        pron => pron.length > 100 || pron.some(phone => !acceptedPhone(phone)),
      )
    )
      throw new Error('Invalid frontend lexicon');
    words.set(key, prons);
    if (words.size > 200_000)
      throw new Error('Frontend lexicon exceeds bounds');
  }
  for (const line of lts.split('\n')) {
    if (!line) continue;
    const split = line.indexOf('\t');
    const key = line.slice(0, split),
      value = line.slice(split + 1);
    if (
      split < 0 ||
      table.has(key) ||
      key.length > 32 ||
      value.length > 200 ||
      (value && value.split('_').some(phone => !acceptedPhone(phone)))
    )
      throw new Error('Invalid LTS data');
    table.set(key, value);
    if (table.size > 100_000) throw new Error('LTS exceeds bounds');
  }
  if (!words.size || !table.size || !onsets.size)
    throw new Error('Missing frontend data');
  return { lexicon: words, lts: table, onsets };
}

/** Pinned English ZIPA convention rewrite, preserving lexical stress. */
export function rewrite(phones: readonly string[]): string[] {
  return phones.map((value, index) => {
    const { ipa, stress } = parsePhone(value);
    const mapped =
      ipa === 'ʌ'
        ? 'ə'
        : ipa === 'ə˞'
        ? 'ɜ˞'
        : ipa === 'l' &&
          (index === phones.length - 1 ||
            !nucleus(parsePhone(phones[index + 1]).ipa))
        ? 'l̴'
        : ipa;
    return mapped + (stress === null ? '' : stress);
  });
}
