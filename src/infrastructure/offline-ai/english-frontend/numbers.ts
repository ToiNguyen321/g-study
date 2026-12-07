// Port of Pronunciada text/numbers.py + _eu_common.number_words (Apache-2.0).
// Pinned provenance and NOTICE live in assets/pronunciation; no Python runtime.
const ones =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const tens = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split(
  ' ',
);
const scales =
  '_ thousand million billion trillion quadrillion quintillion sextillion septillion octillion nonillion decillion'.split(
    ' ',
  );
const ordinals: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};
function below1000(n: number): string {
  const h = Math.floor(n / 100),
    r = n % 100;
  const low =
    r < 20
      ? ones[r]
      : tens[Math.floor(r / 10)] + (r % 10 ? `-${ones[r % 10]}` : '');
  return !h ? low : `${ones[h]} hundred${r ? ` and ${low}` : ''}`;
}
function cardinal(n: bigint): string {
  if (n < 1000n) return below1000(Number(n));
  const scale = Math.floor((n.toString().length - 1) / 3),
    divisor = 1000n ** BigInt(scale),
    rem = n % divisor;
  return `${below1000(Number(n / divisor))} ${scales[scale]}${
    rem ? `${rem < 100n ? ' and ' : ', '}${cardinal(rem)}` : ''
  }`;
}
function ordinal(n: bigint): string {
  const value = cardinal(n),
    cut = Math.max(value.lastIndexOf(' '), value.lastIndexOf('-')) + 1,
    last = value.slice(cut);
  return (
    value.slice(0, cut) +
    (ordinals[last] ??
      (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`))
  );
}
function year(n: bigint): string {
  if (n >= 10000n) return cardinal(n);
  const high = n / 100n,
    low = n % 100n;
  if (!high || (high % 10n === 0n && low < 10n)) return cardinal(n);
  return !low
    ? `${cardinal(high)} hundred`
    : `${cardinal(high)} ${
        low < 10n ? `oh-${ones[Number(low)]}` : cardinal(low)
      }`;
}

/** Exact decimal digits/year/ordinal expansion within upstream's <10^36 bound.
 * Overflow and malformed forms are unsupported input, never a guessed reading.
 */
export function englishNumberWords(
  digits: string,
  suffix: string,
): string[] | null {
  let value = digits;
  if (
    /^\d{1,3}(,\d{3})+$/.test(value) ||
    (value.includes('.') && value.includes(','))
  )
    value = value.replace(/,/g, '');
  else if (value.includes(',')) value = value.replace(/,/g, '.');
  const [whole, fraction] = value.split('.');
  if (
    !/^\d+$/.test(whole) ||
    whole.length > 36 ||
    (fraction !== undefined && !/^\d+$/.test(fraction))
  )
    return null;
  const number = BigInt(whole);
  let output: string;
  if (fraction !== undefined)
    output = `${cardinal(number)} point ${Array.from(fraction)
      .map(digit => ones[Number(digit)])
      .join(' ')}`;
  else if (suffix === 's') {
    const base = whole.length === 4 ? year(number) : cardinal(number);
    output = base.endsWith('y') ? `${base.slice(0, -1)}ies` : `${base}s`;
  } else if (suffix) output = ordinal(number);
  else
    output =
      whole.length === 4 &&
      ((number >= 1100n && number <= 1999n) ||
        (number >= 2010n && number <= 2099n))
        ? year(number)
        : cardinal(number);
  return output.replace(/,/g, ' ').split(/\s+/).filter(Boolean);
}
