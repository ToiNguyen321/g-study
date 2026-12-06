import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import {
  vocabularyStatuses,
  vocabularyTypes,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  VocabularyOccurrence,
  VocabularySense,
  WordSummary,
} from '@/domain/entities/vocabulary/vocabulary';

export function text(row: SqliteRow, key: string) {
  const value = row[key];
  if (typeof value !== 'string') {
    throw new Error(`Invalid vocabulary text field: ${key}.`);
  }
  return value;
}

export function optionalText(row: SqliteRow, key: string) {
  return row[key] === null ? null : text(row, key);
}

export function integer(row: SqliteRow, key: string) {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`Invalid vocabulary integer field: ${key}.`);
  }
  return value;
}

export function flag(row: SqliteRow, key: string) {
  const value = row[key];
  if (value !== 0 && value !== 1) {
    throw new Error(`Invalid vocabulary flag: ${key}.`);
  }
  return value === 1;
}

export function wordStatus(row: SqliteRow) {
  const status = vocabularyStatuses.find(item => item === row.status);
  if (!status) {
    throw new Error('Invalid vocabulary status.');
  }
  return status;
}

export function mapWord(row: SqliteRow): WordSummary {
  const type = vocabularyTypes.find(item => item === row.type);
  if (!type) {
    throw new Error('Invalid vocabulary type.');
  }
  return {
    id: text(row, 'id'),
    surfaceForm: text(row, 'surface_form'),
    type,
    revision: integer(row, 'revision'),
    archived: flag(row, 'archived'),
    status: wordStatus(row),
    firstMeaning: optionalText(row, 'first_meaning'),
    senseCount: integer(row, 'sense_count'),
  };
}

export function mapSense(row: SqliteRow): VocabularySense {
  return {
    id: text(row, 'id'),
    revision: integer(row, 'revision'),
    explanationLanguage: text(row, 'explanation_language'),
    meaning: text(row, 'meaning'),
    definition: text(row, 'definition'),
    example: text(row, 'example'),
    exampleTranslation: text(row, 'example_translation'),
    sourceAttribution: optionalText(row, 'source_attribution') ?? undefined,
  };
}

export function mapOccurrence(row: SqliteRow): VocabularyOccurrence {
  return {
    id: text(row, 'id'),
    senseId: optionalText(row, 'sense_id'),
    materialId: text(row, 'material_id'),
    contentVersion: integer(row, 'content_version'),
    segmentId: text(row, 'segment_id'),
    start: integer(row, 'start_offset'),
    end: integer(row, 'end_offset'),
    text: text(row, 'selected_text'),
    contextSnapshot: text(row, 'context_snapshot'),
    materialTitle: text(row, 'material_title'),
    currentSource: flag(row, 'current_source'),
  };
}
