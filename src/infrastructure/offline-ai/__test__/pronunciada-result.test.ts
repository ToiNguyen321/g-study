import { mapPronunciadaResult } from '../pronunciada-result';

const word = {
  text: 'Hi',
  prob: 0.7,
  omitted: false,
  start: 0,
  end: 0.5,
  phones: [{ ipa: 'h', prob: 0.5, start: 0, end: 0.5 }],
};
function map(
  raw: object,
  text = '😀 Hi Hi',
  spans = [
    [2, 4],
    [5, 7],
  ],
) {
  return mapPronunciadaResult({
    json: JSON.stringify(raw),
    referenceText: text,
    durationMs: 1400,
    engineVersion: 'engine',
    artifactVersion: 'pack',
    scoringVersion: 'scoring',
    target: {
      format: 'pronunciada-target',
      version: 1,
      lang: 'en',
      text,
      words: spans.map(char_span => ({
        text: 'Hi',
        char_span,
        syllables: [{ phones: [{ ipa: 'h' }] }],
      })),
    },
  });
}
test('uses exact code point spans for repeated words and only actual expert heads', () => {
  const result = map({
    scores: { total: 0.8, accuracy: 0.6 },
    warnings: [],
    words: [
      word,
      {
        ...word,
        start: 0.5,
        end: 1,
        phones: [{ ...word.phones[0], start: 0.5, end: 1 }],
      },
    ],
  });
  expect(result.kind).toBe('right');
  if (result.kind === 'left') throw result.error;
  expect(
    result.value.words.map(item => [item.startUtf16, item.endUtf16]),
  ).toEqual([
    [3, 5],
    [6, 8],
  ]);
  expect(result.value.words[0].phones[0]).toMatchObject({
    expected: 'h',
    kind: 'unknown',
    score: 50,
  });
  expect(result.value.words[0].phones[0]).not.toHaveProperty('observed');
  expect(result.value.rawScores.overall).toBe(0.8);
  expect(map({ prob: 0.8, warnings: [], words: [word, word] }).kind).toBe(
    'left',
  );
});
test('silence is insufficient input even when upstream supplies a zero score', () => {
  expect(
    map({
      scores: { total: 0, accuracy: 0 },
      warnings: ['audio is silent'],
      words: [word, word],
    }),
  ).toEqual({ kind: 'left', error: { code: 'insufficientAudio' } });
});

test('an unaligned zero-duration phone keeps its evidence without an invented timestamp', () => {
  const result = map(
    {
      scores: { total: 0.8, accuracy: 0.6 },
      warnings: [],
      words: [
        { ...word, phones: [{ ipa: 'h', prob: 0.5, start: 0.6, end: 0.6 }] },
      ],
    },
    'Hi',
    [[0, 2]],
  );
  expect(result.kind).toBe('right');
  if (result.kind === 'left') throw result.error;
  expect(result.value.words[0].phones[0]).toEqual({
    expected: 'h',
    score: 50,
    rawProbability: 0.5,
    kind: 'unknown',
  });
  expect(result.value.limitations).toContain('unalignedPhoneTiming');
});

test.each([
  { start: 0.4, end: 0.6 }, // A real interval outside the word is still invalid.
  { start: 0.6, end: 0.5 },
  { start: 2, end: 2 }, // Even an unaligned location must be inside the audio.
])('rejects malformed phone timing rather than clamping it', timing => {
  expect(
    map(
      {
        scores: { total: 0.8, accuracy: 0.6 },
        warnings: [],
        words: [{ ...word, phones: [{ ipa: 'h', prob: 0.5, ...timing }] }],
      },
      'Hi',
      [[0, 2]],
    ),
  ).toEqual({ kind: 'left', error: { code: 'invalidResult' } });
});
