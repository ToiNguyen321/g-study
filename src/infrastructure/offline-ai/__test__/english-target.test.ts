import { parseEnglishFrontendData } from '../english-frontend/data';
import { createEnglishTarget } from '../english-frontend/target';
import { englishNumberWords } from '../english-frontend/numbers';

const data = () =>
  parseEnglishFrontendData(
    [
      '#onsets\th f+ɹ',
      'hello\th ə l oʊ1',
      'it\tɪ1 t',
      'get\tg ɛ1 t',
      'the\tð ə',
      'apple\tæ1 p ə l',
    ].join('\n'),
    '|q|\tk',
  );

test('local frontend preserves repeated code point spans and supported connected variants', () => {
  const result = createEnglishTarget('😀 Get it. Get it.', data());
  expect(result.kind).toBe('right');
  if (result.kind === 'left') throw result.error;
  expect(result.value.words.map(word => word.char_span)).toEqual([
    [2, 5],
    [6, 8],
    [10, 13],
    [14, 16],
  ]);
  expect(
    result.value.words[0].syllables
      .flatMap(syllable => syllable.phones)
      .find(phone => phone.ipa === 't')?.alts,
  ).toContainEqual(['ɾ', Math.log(0.25)]);
  expect(result.value.words.every(word => !word.oov)).toBe(true);
});

test('vowel-conditioned article variants do not mutate the original snapshot; unknown words stay uncertain', () => {
  const result = createEnglishTarget('The apple q.', data());
  expect(result.kind).toBe('right');
  if (result.kind === 'left') throw result.error;
  expect(result.value.text).toBe('The apple q.');
  expect(
    result.value.words[0].syllables
      .flatMap(syllable => syllable.phones)
      .find(phone => phone.ipa === 'ə')?.alts,
  ).toContainEqual(['i', Math.log(0.5)]);
  expect(result.value.words[2]).toMatchObject({ oov: true, uncertain: true });
  expect(createEnglishTarget('unavailable', data()).kind).toBe('left');
});

test('number expansion retains English year, ordinal, grouped and fractional semantics', () => {
  expect(englishNumberWords('1999', '')).toEqual(['nineteen', 'ninety-nine']);
  expect(englishNumberWords('21', 'st')).toEqual(['twenty-first']);
  expect(englishNumberWords('1,000', '')).toEqual(['one', 'thousand']);
  expect(englishNumberWords('2.05', '')).toEqual([
    'two',
    'point',
    'zero',
    'five',
  ]);
  expect(englishNumberWords('9'.repeat(37), '')).toBeNull();
});
