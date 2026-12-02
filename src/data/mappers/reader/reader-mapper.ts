import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import {
  defaultHighlightColor,
  isHighlightColor,
} from '@/domain/entities/reader/reader';
import type {
  Annotation,
  ReaderSegment,
} from '@/domain/entities/reader/reader';

export function readerText(row: SqliteRow, key: string) {
  const value = row[key];
  if (typeof value !== 'string') {
    throw new Error(`Invalid Reader text field: ${key}.`);
  }
  return value;
}

export function readerInteger(row: SqliteRow, key: string) {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`Invalid Reader integer field: ${key}.`);
  }
  return value;
}

export function mapReaderSegment(row: SqliteRow): ReaderSegment {
  return { id: readerText(row, 'id'), text: readerText(row, 'text') };
}

export function mapAnnotation(row: SqliteRow): Annotation {
  const kind = row.kind;
  if (kind !== 'note' && kind !== 'highlight') {
    throw new Error('Invalid annotation kind.');
  }
  return {
    id: readerText(row, 'id'),
    materialId: readerText(row, 'material_id'),
    segmentId: readerText(row, 'segment_id'),
    contentVersion: readerInteger(row, 'content_version'),
    start: readerInteger(row, 'start_offset'),
    end: readerInteger(row, 'end_offset'),
    text: readerText(row, 'selected_text'),
    revision: readerInteger(row, 'revision'),
    kind,
    note: row.note === null ? null : readerText(row, 'note'),
    color: isHighlightColor(row.color) ? row.color : defaultHighlightColor,
  };
}
