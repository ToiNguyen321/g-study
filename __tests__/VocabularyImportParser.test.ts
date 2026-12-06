import {
  detectImportDelimiter,
  validateImportDraft,
  parseVocabularyImport,
} from '@/domain/use-cases/vocabulary/import-parser';

test('parses quoted CSV and versioned JSON without treating formulas as code', () => {
  expect(
    parseVocabularyImport(
      '\uFEFF"clear, mind","thư thái\nnhẹ nhõm"\r\n=1+1,two',
      'comma',
    ),
  ).toEqual([
    { term: 'clear, mind', meaning: 'thư thái\nnhẹ nhõm' },
    { term: '=1+1', meaning: 'two' },
  ]);
  expect(
    parseVocabularyImport(
      '{"version":1,"items":[{"term":"habit","meaning":"thói quen"}]}',
      'line',
    )[0],
  ).toMatchObject({ term: 'habit', meaning: 'thói quen' });
});

test('rejects malformed quotes and oversized imports', () => {
  expect(() => parseVocabularyImport('"unclosed', 'comma')).toThrow(
    'invalidQuote',
  );
  expect(() => parseVocabularyImport('x\n'.repeat(1001), 'line')).toThrow(
    'tooManyItems',
  );
  expect(() =>
    parseVocabularyImport('x'.repeat(2 * 1024 * 1024 + 1), 'line'),
  ).toThrow('inputTooLarge');
});

test('allows exactly 1000 data rows with headers but rejects a 1001st item', () => {
  expect(
    parseVocabularyImport(
      'term,meaning\n' + 'habit,thói quen\n'.repeat(1000),
      'comma',
    ),
  ).toHaveLength(1000);
  expect(() =>
    parseVocabularyImport(
      'term,meaning\n' + 'habit,thói quen\n'.repeat(1001),
      'comma',
    ),
  ).toThrow('tooManyItems');
  expect(() => parseVocabularyImport('habit\n'.repeat(1001), 'line')).toThrow(
    'tooManyItems',
  );
});

test('rejects invalid encoding, invalid column mappings and more than 32 columns', () => {
  expect(() => parseVocabularyImport('\ud800', 'line')).toThrow(
    'invalidEncoding',
  );
  expect(() =>
    parseVocabularyImport('a,b', 'comma', { termColumn: 0, meaningColumn: 0 }),
  ).toThrow('invalidMapping');
  expect(() =>
    parseVocabularyImport(Array(33).fill('x').join(','), 'comma'),
  ).toThrow('tooManyColumns');
  expect(
    parseVocabularyImport('meaning,extra,term\nnghĩa,x,word', 'comma'),
  ).toEqual([{ term: 'word', meaning: 'nghĩa' }]);
});

test('detects clear delimiters while ignoring quoted punctuation and preserving ambiguous choices', () => {
  expect(detectImportDelimiter('"clear, mind" | thư thái')).toBe('pipe');
  expect(detectImportDelimiter('term,meaning')).toBe('comma');
  expect(detectImportDelimiter('habit\tthói quen')).toBe('tab');
  expect(detectImportDelimiter('make progress')).toBe('line');
  expect(detectImportDelimiter('a,b|c')).toBeUndefined();
});

test('rejects oversized edited drafts and invalid fields without truncation', () => {
  expect(() =>
    validateImportDraft([{ term: 'x'.repeat(301), meaning: '' }]),
  ).toThrow('invalidItems');
  expect(() =>
    validateImportDraft([
      {
        term: 'x',
        meaning: 'y',
        sourceAttribution: 'x'.repeat(4 * 1024 * 1024),
      },
    ]),
  ).toThrow('draftTooLarge');
});
