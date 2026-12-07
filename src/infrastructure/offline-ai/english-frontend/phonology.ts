import {
  commonPrior,
  mediumPrior,
  lowPrior,
  nucleus,
  parsePhone,
  rewrite,
  rules,
  validPhone,
} from './data';

export type WorkingPhone = {
  ipa: string;
  nucleus: boolean;
  stress: number | null;
  alts: [string, number][];
};
export type WorkingWord = {
  text: string;
  span: [number, number];
  items: string[];
  phones: WorkingPhone[];
  syllables: { start: number; end: number; stress: number }[];
  oov: boolean;
  uncertain: boolean;
};
const functionWords = new Set(rules.FUNCTION);
const weak = new Map(Object.entries(rules.WEAK));
const hWeak = new Set(rules.H_WEAK);

export function addAlternative(
  phone: WorkingPhone,
  value: string,
  prior: number,
) {
  const ipa = value.normalize('NFD');
  if (ipa === phone.ipa || (ipa && !validPhone(ipa))) return;
  const existing = phone.alts.find(item => item[0] === ipa);
  if (existing) {
    if (prior > existing[1]) existing[1] = prior;
  } else phone.alts.push([ipa, Math.min(0, prior)]);
}
const sonority = (ipa: string) =>
  nucleus(ipa)
    ? 6
    : 'jwɥ'.includes(ipa[0])
    ? 5
    : 'lrɾɹʎɫɭɻʀ'.includes(ipa[0])
    ? 4
    : 'mnɲŋɱ'.includes(ipa[0])
    ? 3
    : 'ptkbdgqcɟʔ'.includes(ipa[0])
    ? 1
    : 2;

/** Maximal legal onset; ties in consonant sonority keep the first phone, matching
 * the pinned reference. Stress belongs to syllables, not a guessed phone label.
 */
export function syllabify(phones: WorkingPhone[], onsets: ReadonlySet<string>) {
  const nuclei = phones.flatMap((phone, index) =>
    phone.nucleus ? [index] : [],
  );
  if (!nuclei.length) {
    let best = 0;
    for (let index = 1; index < phones.length; index++)
      if (sonority(phones[index].ipa) > sonority(phones[best].ipa))
        best = index;
    phones[best].nucleus = true;
    nuclei.push(best);
  }
  const bounds = [0];
  for (let index = 0; index < nuclei.length - 1; index++) {
    const left = nuclei[index],
      right = nuclei[index + 1],
      cluster = phones.slice(left + 1, right);
    let split = cluster.length;
    for (let start = 0; start <= cluster.length; start++) {
      const rest = cluster.slice(start).map(phone => phone.ipa);
      if (
        rest.length <= 1 ||
        (rest.length <= 3 && onsets.has(rest.join('+')))
      ) {
        split = start;
        break;
      }
    }
    bounds.push(left + 1 + split);
  }
  bounds.push(phones.length);
  return nuclei.map((index, position) => ({
    start: bounds[position],
    end: bounds[position + 1],
    stress: phones[index].stress ?? 0,
  }));
}

/** Levenshtein alignment for per-slot variants. Insertions attach to the adjacent
 * canonical slot exactly as upstream; this is reference variation, not recognition.
 */
function alignVariant(
  canonical: string[],
  alternative: string[],
): string[] | null {
  if (
    canonical.length === alternative.length &&
    canonical.every((phone, index) => phone === alternative[index])
  )
    return null;
  const n = canonical.length,
    m = alternative.length;
  const cost = Array.from({ length: n + 1 }, () =>
    Array<number>(m + 1).fill(0),
  );
  for (let i = 0; i <= n; i++) cost[i][0] = i;
  for (let j = 0; j <= m; j++) cost[0][j] = j;
  const substitution = (i: number, j: number) =>
    canonical[i] === alternative[j]
      ? 0
      : nucleus(canonical[i]) === nucleus(alternative[j])
      ? 1
      : 1.5;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      cost[i][j] = Math.min(
        cost[i - 1][j] + 1,
        cost[i][j - 1] + 1,
        cost[i - 1][j - 1] + substitution(i - 1, j - 1),
      );
  const out = Array<string>(n).fill('');
  let pending: string[] = [];
  let i = n,
    j = m;
  while (i || j) {
    if (
      i &&
      j &&
      cost[i][j] === cost[i - 1][j - 1] + substitution(i - 1, j - 1)
    ) {
      out[i - 1] = alternative[j - 1] + pending.reverse().join('');
      pending = [];
      i--;
      j--;
    } else if (i && cost[i][j] === cost[i - 1][j] + 1) {
      out[i - 1] = pending.reverse().join('');
      pending = [];
      i--;
    } else {
      pending.push(alternative[j - 1]);
      j--;
    }
  }
  if (pending.length) out[0] = pending.reverse().join('') + out[0];
  return out;
}

/** Apply only variants supported by the pinned English rules. */
export function applyEnglishWordVariants(word: WorkingWord, prons: string[][]) {
  const phones = word.phones;
  if (prons.length > 1 && prons[1].length === phones.length)
    for (let index = 0; index < phones.length; index++)
      addAlternative(
        phones[index],
        parsePhone(prons[1][index]).ipa,
        mediumPrior,
      );
  if (
    word.items.length === 1 &&
    functionWords.has(word.items[0]) &&
    word.syllables.length === 1
  )
    word.syllables[0].stress = 0;
  const readings =
    word.items.length === 1 ? weak.get(word.items[0]) : undefined;
  if (readings)
    for (const [pron, prior] of readings.slice(1)) {
      if (typeof pron !== 'string' || typeof prior !== 'number')
        throw new Error('Invalid pinned English variant');
      const aligned = alignVariant(
        phones.map(phone => phone.ipa),
        rewrite(pron.split(' ')),
      );
      if (aligned)
        aligned.forEach((phone, index) =>
          addAlternative(phones[index], phone, prior),
        );
    }
  const stress = new Map<number, number>();
  for (const syllable of word.syllables)
    for (let index = syllable.start; index < syllable.end; index++) {
      stress.set(index, syllable.stress);
      const phone = phones[index];
      if (phone.ipa === 'l̴') addAlternative(phone, 'l', commonPrior);
      else if (phone.ipa === 'l') addAlternative(phone, 'l̴', commonPrior);
      else if (phone.ipa === 'ɜ˞') addAlternative(phone, 'ə˞', commonPrior);
      else if (phone.ipa === 'ə' && syllable.stress)
        addAlternative(phone, 'ʌ', mediumPrior);
      else if (phone.ipa === 'ɔ') addAlternative(phone, 'ɑ', mediumPrior);
    }
  const last = phones.length - 1;
  if (
    phones.length >= 3 &&
    phones[last - 1].ipa === 'ə' &&
    ['n', 'l̴', 'l', 'm'].includes(phones[last].ipa) &&
    !phones[last - 2].nucleus &&
    word.syllables[word.syllables.length - 1].stress === 0
  )
    addAlternative(phones[last - 1], '', commonPrior);
  if (
    word.items.length === 1 &&
    word.items[0].endsWith('ing') &&
    phones.length >= 3 &&
    phones[last].ipa === 'ŋ' &&
    phones[last - 1].ipa === 'ɪ'
  )
    addAlternative(phones[last], 'n', lowPrior);
  for (let index = 1; index < last; index++)
    if (
      ['t', 'd'].includes(phones[index].ipa) &&
      (phones[index - 1].nucleus ||
        ['ɹ', 'n'].includes(phones[index - 1].ipa)) &&
      phones[index + 1].nucleus &&
      !stress.get(index + 1)
    ) {
      addAlternative(phones[index], 'ɾ', mediumPrior);
      if (phones[index].ipa === 't')
        addAlternative(phones[index], 'd', mediumPrior);
    }
}

/** Cross-word variants must run after all words have their canonical nuclei. */
export function applyConnectedEnglish(words: WorkingWord[]) {
  words.forEach((word, index) => {
    const phones = word.phones,
      last = phones[phones.length - 1],
      before = phones[phones.length - 2],
      next = words[index + 1];
    const beforeVowel = next && next.phones[0].nucleus,
      beforeConsonant = next && !next.phones[0].nucleus;
    if (
      ['t', 'd'].includes(last.ipa) &&
      before &&
      beforeVowel &&
      (before.nucleus || ['ɹ', 'n'].includes(before.ipa))
    ) {
      addAlternative(last, 'ɾ', mediumPrior);
      if (last.ipa === 't') addAlternative(last, 'd', mediumPrior);
    }
    if (
      ['t', 'd'].includes(last.ipa) &&
      before &&
      !before.nucleus &&
      before.ipa !== 'ɹ'
    )
      addAlternative(last, '', beforeConsonant ? mediumPrior : lowPrior);
    if (last.ipa === 't' && beforeConsonant)
      addAlternative(last, 'ʔ', lowPrior);
    if (
      index > 0 &&
      word.items.length === 1 &&
      hWeak.has(word.items[0]) &&
      phones[0].ipa === 'h'
    )
      addAlternative(phones[0], '', commonPrior);
    if (word.items.length === 1 && word.items[0] === 'the' && beforeVowel)
      addAlternative(last, 'i', commonPrior);
  });
}
