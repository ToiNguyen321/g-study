import type { VocabularyType } from '@/domain/entities/vocabulary/vocabulary';

export type ImportItem = {
  term: string;
  meaning: string;
  type?: string;
  phonetic?: string;
  partOfSpeech?: string;
  example?: string;
  exampleTranslation?: string;
  sourceAttribution?: string;
};

export type ImportDelimiter = 'line' | 'pipe' | 'tab' | 'comma';
const maxBytes = 2 * 1024 * 1024;
const maxItems = 1000;

/** The identity must match F03 in preview, duplicate resolution, and commit. */
export function importItemType(item: ImportItem): VocabularyType {
  return item.type === 'word' || item.type === 'phrase' || item.type === 'idiom'
    ? item.type
    : item.term.trim().includes(' ')
    ? 'phrase'
    : 'word';
}

/** Reject oversized edited drafts as well as oversized source files. */
export function validateImportDraft(items: readonly ImportItem[]): void {
  if (
    !items.length ||
    items.length > maxItems ||
    items.some(item => !isValidImportItem(item))
  )
    throw new Error('invalidItems');
  if (JSON.stringify(items).length * 2 > 8 * 1024 * 1024)
    throw new Error('draftTooLarge');
}

/** Detect only unambiguous separators outside quoted fields; ambiguous inputs keep the chosen format. */
export function detectImportDelimiter(
  input: string,
): ImportDelimiter | undefined {
  const first = input.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0];
  const found = new Set<ImportDelimiter>();
  let quoted = false;
  for (let i = 0; i < first.length; i++) {
    const char = first[i];
    if (char === '"') {
      if (quoted && first[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted) {
      if (char === '|') found.add('pipe');
      if (char === '\t') found.add('tab');
      if (char === ',') found.add('comma');
    }
  }
  return found.size === 0
    ? 'line'
    : found.size === 1
    ? [...found][0]
    : undefined;
}

/** Invalid rows stay editable in preview and cannot be committed. */
export function isValidImportItem(item: ImportItem): boolean {
  return (
    !!item.term.trim() &&
    item.term.length <= 300 &&
    item.meaning.length <= 2000 &&
    (item.type === undefined ||
      ['word', 'phrase', 'idiom'].includes(item.type)) &&
    (item.example?.length ?? 0) <= 2000 &&
    (item.exampleTranslation?.length ?? 0) <= 2000
  );
}

/** Parses bounded local input only; callers must resolve conflicts before committing. */
export function parseVocabularyImport(
  input: string,
  delimiter: ImportDelimiter,
  mapping?: { termColumn: number; meaningColumn: number },
): ImportItem[] {
  // Count UTF-8 bytes without relying on a platform TextEncoder polyfill.
  if (input.length > maxBytes) throw new Error('inputTooLarge');
  let bytes = 0;
  for (const character of input) {
    const point = character.codePointAt(0) ?? 0;
    bytes += point <= 0x7f ? 1 : point <= 0x7ff ? 2 : point <= 0xffff ? 3 : 4;
    if (point >= 0xd800 && point <= 0xdfff) throw new Error('invalidEncoding');
    if (bytes > maxBytes) throw new Error('inputTooLarge');
  }
  const text = input.replace(/^\uFEFF/, '');
  let items: ImportItem[];
  if (text.trimStart().startsWith('{')) {
    const value: unknown = JSON.parse(text);
    if (
      !value ||
      typeof value !== 'object' ||
      !('version' in value) ||
      value.version !== 1 ||
      !('items' in value) ||
      !Array.isArray(value.items)
    )
      throw new Error('invalidJson');
    items = value.items.map((item: unknown) => {
      if (
        !item ||
        typeof item !== 'object' ||
        !('term' in item) ||
        typeof item.term !== 'string'
      )
        throw new Error('invalidJson');
      const record: Record<string, unknown> = Object.fromEntries(
        Object.entries(item),
      );
      const read = (key: string) => {
        const field = record[key];
        if (field !== undefined && typeof field !== 'string')
          throw new Error('invalidJson');
        return field as string | undefined;
      };
      return {
        term: item.term,
        meaning: read('meaning') ?? '',
        type: read('type'),
        phonetic: read('phonetic'),
        partOfSpeech: read('partOfSpeech'),
        example: read('example'),
        exampleTranslation: read('exampleTranslation'),
      };
    });
  } else {
    const separator = { line: '\n', pipe: '|', tab: '\t', comma: ',' }[
      delimiter
    ];
    const rows: string[][] = [];
    let row: string[] = [],
      field = '',
      quoted = false,
      afterQuote = false;
    const finishRow = () => {
      row.push(field);
      if (row.length > 32) throw new Error('tooManyColumns');
      if (row.some(cell => cell.trim())) rows.push(row);
      if (rows.length > maxItems + 1) throw new Error('tooManyItems');
      row = [];
      field = '';
      afterQuote = false;
    };
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (quoted) {
        if (char === '"' && text[i + 1] === '"') {
          field += '"';
          i++;
        } else if (char === '"') {
          quoted = false;
          afterQuote = true;
        } else field += char;
      } else if (char === '"' && field.length === 0 && !afterQuote)
        quoted = true;
      else if (char === '\n' || char === '\r') {
        if (char === '\r' && text[i + 1] === '\n') i++;
        finishRow();
      } else if (delimiter !== 'line' && char === separator) {
        row.push(field);
        if (row.length >= 32) throw new Error('tooManyColumns');
        field = '';
        afterQuote = false;
      } else {
        if (afterQuote && !/\s/.test(char)) throw new Error('invalidQuote');
        if (!afterQuote) field += char;
      }
    }
    if (quoted) throw new Error('invalidQuote');
    if (field || row.length) finishRow();
    const header = rows[0]?.map(value => value.trim().toLowerCase());
    const termColumn =
      header?.findIndex(value =>
        ['term', 'word', 'từ', 'tu'].includes(value),
      ) ?? -1;
    const meaningColumn =
      header?.findIndex(value =>
        ['meaning', 'definition', 'nghĩa', 'nghia'].includes(value),
      ) ?? -1;
    const hasHeader =
      termColumn >= 0 && meaningColumn >= 0 && termColumn !== meaningColumn;
    if (
      mapping &&
      (!Number.isInteger(mapping.termColumn) ||
        !Number.isInteger(mapping.meaningColumn) ||
        mapping.termColumn < 0 ||
        mapping.termColumn > 31 ||
        mapping.meaningColumn < 0 ||
        mapping.meaningColumn > 31 ||
        mapping.termColumn === mapping.meaningColumn)
    )
      throw new Error('invalidMapping');
    items = (hasHeader ? rows.slice(1) : rows).map(columns => ({
      term: (
        columns[mapping?.termColumn ?? (hasHeader ? termColumn : 0)] ?? ''
      ).trim(),
      meaning: (
        columns[mapping?.meaningColumn ?? (hasHeader ? meaningColumn : 1)] ?? ''
      ).trim(),
    }));
  }
  if (items.length > maxItems) throw new Error('tooManyItems');
  return items.map(item => {
    const term = item.term.trim(),
      meaning = item.meaning.trim();
    return { ...item, term, meaning };
  });
}
