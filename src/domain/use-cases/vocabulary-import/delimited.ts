/**
 * Parses explicitly selected CSV or TSV. Callers must validate input bytes before
 * decoding; optional limits bound row and column allocations during parsing.
 * Malformed quoting or an exceeded limit throws without returning partial rows.
 */
export function parseDelimited(
  text: string,
  delimiter: ',' | '\t',
  limits?: { maxRows: number; maxColumns: number },
): string[][] {
  if (
    limits &&
    (!Number.isInteger(limits.maxRows) ||
      limits.maxRows < 1 ||
      !Number.isInteger(limits.maxColumns) ||
      limits.maxColumns < 1)
  ) {
    throw new Error('Invalid delimited limits');
  }
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let closed = false;
  const input = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (quoted) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else {
        field += char;
      }
    } else if (char === delimiter || char === '\n' || char === '\r') {
      if (limits && row.length >= limits.maxColumns)
        throw new Error('Too many columns');
      row.push(field);
      field = '';
      closed = false;
      if (char !== delimiter) {
        if (limits && rows.length >= limits.maxRows)
          throw new Error('Too many rows');
        rows.push(row);
        row = [];
        if (char === '\r' && input[i + 1] === '\n') i++;
      }
    } else if (char === '"' && field.length === 0 && !closed) {
      quoted = true;
    } else {
      if (closed || char === '"') throw new Error('Invalid delimited input');
      field += char;
    }
  }
  if (quoted) throw new Error('Invalid delimited input');
  if (row.length || field || closed) {
    if (limits && row.length >= limits.maxColumns)
      throw new Error('Too many columns');
    if (limits && rows.length >= limits.maxRows)
      throw new Error('Too many rows');
    rows.push([...row, field]);
  }
  return rows;
}
