import { parseDelimited } from '@/domain/use-cases/vocabulary-import/delimited';

test('reads quoted commas, escaped quotes, multiline text and BOM', () => {
  expect(
    parseDelimited('\uFEFFterm,meaning\r\n"a,b","one ""two""\nthree"', ','),
  ).toEqual([
    ['term', 'meaning'],
    ['a,b', 'one "two"\nthree'],
  ]);
});

test('bounds rows and columns without treating quoted newlines as rows', () => {
  const limits = { maxRows: 2, maxColumns: 2 };
  expect(parseDelimited('"a\nb",c\nd,e\n', ',', limits)).toEqual([
    ['a\nb', 'c'],
    ['d', 'e'],
  ]);
  expect(() => parseDelimited('a\nb\nc', ',', limits)).toThrow('Too many rows');
  expect(() => parseDelimited('a,b,c', ',', limits)).toThrow(
    'Too many columns',
  );
  expect(() =>
    parseDelimited('a', ',', { maxRows: 0, maxColumns: 1 }),
  ).toThrow();
});

test('handles tabs and empty trailing fields and rejects malformed quoting', () => {
  expect(parseDelimited('a\tb\t\n', '\t')).toEqual([['a', 'b', '']]);
  expect(() => parseDelimited('"unfinished', ',')).toThrow();
  expect(() => parseDelimited('"a"b,c', ',')).toThrow();
});
