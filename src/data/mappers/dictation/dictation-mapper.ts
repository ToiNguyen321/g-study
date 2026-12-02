import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import { dictationTokenLimit } from '@/domain/entities/dictation/dictation';
import type {
  DictationAttempt,
  DictationEdit,
  DictationSnapshot,
} from '@/domain/entities/dictation/dictation';

export function mapDictationAttempt(row: SqliteRow): DictationAttempt {
  if (
    (row.status !== 'draft' && row.status !== 'submitted') ||
    (row.transcript_revealed !== 0 && row.transcript_revealed !== 1)
  ) {
    throw new Error('Invalid dictation attempt state.');
  }
  return {
    id: readerText(row, 'id'),
    materialId: readerText(row, 'material_id'),
    contentVersion: readerInteger(row, 'content_version'),
    segmentId: readerText(row, 'segment_id'),
    revision: readerInteger(row, 'revision'),
    userAnswer: readerText(row, 'user_answer'),
    referenceText: readerText(row, 'reference_text'),
    status: row.status,
    transcriptRevealed: row.transcript_revealed === 1,
  };
}

function edit(value: unknown): value is DictationEdit {
  if (!value || typeof value !== 'object' || !('kind' in value)) return false;
  const expected =
    'expected' in value &&
    typeof value.expected === 'string' &&
    value.expected.length > 0;
  const actual =
    'actual' in value &&
    typeof value.actual === 'string' &&
    value.actual.length > 0;
  return (
    (value.kind === 'missing' && expected) ||
    (value.kind === 'extra' && actual) ||
    (value.kind === 'replacement' && expected && actual)
  );
}

export function mapDictationAssessment(
  row: SqliteRow,
): DictationSnapshot['assessment'] {
  const score = readerInteger(row, 'score');
  const counts: unknown = JSON.parse(readerText(row, 'metrics'));
  const edits: unknown = JSON.parse(readerText(row, 'errors'));
  if (
    !counts ||
    typeof counts !== 'object' ||
    !('distance' in counts) ||
    !('referenceTokens' in counts) ||
    !Array.isArray(edits) ||
    !edits.every(edit) ||
    typeof counts.distance !== 'number' ||
    !Number.isSafeInteger(counts.distance) ||
    typeof counts.referenceTokens !== 'number' ||
    !Number.isSafeInteger(counts.referenceTokens) ||
    counts.referenceTokens < 1 ||
    counts.referenceTokens > dictationTokenLimit ||
    counts.distance !== edits.length ||
    counts.distance > dictationTokenLimit ||
    score !==
      Math.round(
        Math.max(0, 100 * (1 - counts.distance / counts.referenceTokens)),
      )
  ) {
    throw new Error('Invalid dictation assessment.');
  }
  return {
    id: readerText(row, 'id'),
    version: readerText(row, 'prompt_version'),
    score,
    edits,
    distance: counts.distance,
    referenceTokens: counts.referenceTokens,
  };
}
