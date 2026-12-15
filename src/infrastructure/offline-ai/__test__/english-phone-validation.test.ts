import { parseEnglishFrontendData } from '../english-frontend/data';

const header = '#onsets\th f+ɹ\n';

test('keeps repeated phones with different lexical stress unchanged', () => {
  const parsed = parseEnglishFrontendData(
    header + 'hello\th ə l oʊ1\th ə l oʊ0\nhey\th ə',
    '|h|\th_ə',
  );
  expect(parsed.lexicon.get('hello')).toEqual([
    ['h', 'ə', 'l', 'oʊ1'],
    ['h', 'ə', 'l', 'oʊ0'],
  ]);
  expect(parsed.lts.get('|h|')).toBe('h_ə');
});

test('rejects invalid suffixes and duplicate keys after valid tokens', () => {
  const valid = header + 'one\th ə1';
  expect(() => parseEnglishFrontendData(valid + ' ə1!', '|h|\th')).toThrow();
  expect(() => parseEnglishFrontendData(valid, '|h|\th_ə1_ə1!')).toThrow();
  expect(() =>
    parseEnglishFrontendData(valid + '\none\th ə1', '|h|\th'),
  ).toThrow();
});

test('still validates phones after more than 512 distinct valid tokens', () => {
  const lines = Array.from(
    { length: 514 },
    (_, n) =>
      'w' + n + '\t' + n.toString(2).replace(/0/g, 'h').replace(/1/g, 't'),
  );
  const lexicon = header + lines.join('\n');
  expect(parseEnglishFrontendData(lexicon, '|h|\th').lexicon.size).toBe(514);
  expect(() => parseEnglishFrontendData(lexicon + ' !', '|h|\th')).toThrow();
});
