export type WordPieceResult =
  | { kind: 'tokens'; ids: number[] }
  | { kind: 'unsupported' | 'tooLong' | 'invalidVocabulary' };

/** BERT pair layout for the same bounded ASCII QA profile. Both sentences retain
 * every token; segment IDs change only after the premise separator. Not a grade.
 */
export function encodeAsciiWordPiecePair(
  premise: string,
  hypothesis: string,
  vocabulary: ReadonlyMap<string, number>,
  limit = 256,
) {
  const first = encodeAsciiWordPiece(premise, vocabulary, limit);
  if (first.kind !== 'tokens') return first;
  const second = encodeAsciiWordPiece(hypothesis, vocabulary, limit);
  if (second.kind !== 'tokens') return second;
  const ids = [...first.ids, ...second.ids.slice(1)];
  if (ids.length > limit) return { kind: 'tooLong' } as const;
  return {
    kind: 'tokens',
    ids,
    typeIds: [...first.ids.map(() => 0), ...second.ids.slice(1).map(() => 1)],
  } as const;
}

/** Bounded ASCII QA profile for the approved uncased BERT WordPiece vocabulary.
 * Rejects unsupported Unicode/reserved tokens rather than approximating the full
 * Hugging Face normalizer. This is not yet a general production tokenizer.
 * Real special tokens count toward the limit; inputs are never truncated.
 */
export function encodeAsciiWordPiece(
  text: string,
  vocabulary: ReadonlyMap<string, number>,
  limit = 128,
): WordPieceResult {
  const cls = vocabulary.get('[CLS]'),
    sep = vocabulary.get('[SEP]'),
    unknown = vocabulary.get('[UNK]');
  if (
    cls === undefined ||
    sep === undefined ||
    unknown === undefined ||
    !Number.isSafeInteger(limit) ||
    limit < 2
  )
    return { kind: 'invalidVocabulary' };
  if (
    text.length > 8192 ||
    /[^\x20-\x7e\t\n\r]/.test(text) ||
    /\[(?:CLS|SEP|PAD|MASK|UNK)\]/i.test(text)
  )
    return { kind: 'unsupported' };
  const tokens = text.toLowerCase().match(/[a-z0-9]+|[^a-z0-9\s]/g) ?? [];
  const ids = [cls];
  for (const token of tokens) {
    const pieces: number[] = [];
    let start = 0;
    if (token.length <= 100) {
      while (start < token.length) {
        let end = token.length;
        let selected: number | undefined;
        while (end > start) {
          selected = vocabulary.get(
            `${start ? '##' : ''}${token.slice(start, end)}`,
          );
          if (selected !== undefined) break;
          end--;
        }
        if (selected === undefined) {
          pieces.length = 0;
          break;
        }
        pieces.push(selected);
        start = end;
      }
    }
    ids.push(...(pieces.length ? pieces : [unknown]));
    if (ids.length + 1 > limit) return { kind: 'tooLong' };
  }
  ids.push(sep);
  return { kind: 'tokens', ids };
}
