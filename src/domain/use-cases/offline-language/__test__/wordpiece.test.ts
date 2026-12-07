import { encodeAsciiWordPiece, encodeAsciiWordPiecePair } from '../wordpiece';
const vocab = new Map([
  ['[CLS]', 101],
  ['[SEP]', 102],
  ['[UNK]', 100],
  ['hello', 7592],
  ['world', 2088],
  ['!', 999],
  ['play', 10],
  ['##ing', 11],
]);
it('encodes pair separators and type IDs without losing either sentence', () => {
  expect(encodeAsciiWordPiecePair('hello', 'world', vocab)).toEqual({
    kind: 'tokens',
    ids: [101, 7592, 102, 2088, 102],
    typeIds: [0, 0, 0, 1, 1],
  });
  expect(encodeAsciiWordPiecePair('hello', 'world', vocab, 4)).toEqual({
    kind: 'tooLong',
  });
});
it('counts real special tokens, lowercases and splits punctuation using pinned vocabulary IDs', () => {
  expect(encodeAsciiWordPiece('Hello world!', vocab)).toEqual({
    kind: 'tokens',
    ids: [101, 7592, 2088, 999, 102],
  });
  expect(encodeAsciiWordPiece('playing', vocab)).toEqual({
    kind: 'tokens',
    ids: [101, 10, 11, 102],
  });
});
it('replaces the entire OOV word and never truncates over-budget input', () => {
  expect(encodeAsciiWordPiece('playings', vocab)).toEqual({
    kind: 'tokens',
    ids: [101, 100, 102],
  });
  expect(encodeAsciiWordPiece('hello world', vocab, 3)).toEqual({
    kind: 'tooLong',
  });
  expect(encodeAsciiWordPiece('x'.repeat(101), vocab)).toEqual({
    kind: 'tokens',
    ids: [101, 100, 102],
  });
});
it('does not silently claim parity for unsupported Unicode or injected special tokens', () => {
  for (const text of ['café', 'Tiếng Việt', '[MASK]', 'hello\u0000world'])
    expect(encodeAsciiWordPiece(text, vocab)).toEqual({ kind: 'unsupported' });
  expect(encodeAsciiWordPiece('hello', new Map())).toEqual({
    kind: 'invalidVocabulary',
  });
});
