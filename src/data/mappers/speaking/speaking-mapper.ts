import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import { speakingModes } from '@/domain/entities/speaking/speaking';
import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';

/** Maps the immutable submitted speaking snapshot shared by speaking and acoustic assessment. */
export function mapSpeakingAttempt(row: SqliteRow): SpeakingAttempt {
  const mode = speakingModes.find(value => value === row.speaking_mode);
  if (!mode || row.relative_path !== `recordings/${row.recording_asset_id}.m4a`)
    throw new Error('Invalid speaking snapshot.');
  return {
    id: readerText(row, 'id'),
    materialId: readerText(row, 'material_id'),
    segmentId: readerText(row, 'segment_id'),
    contentVersion: readerInteger(row, 'content_version'),
    referenceText: readerText(row, 'reference_text'),
    locale: readerText(row, 'source_language'),
    mode,
    createdAt: readerText(row, 'created_at'),
    asset: {
      fileId: readerText(row, 'recording_asset_id'),
      checksum: readerText(row, 'checksum'),
      byteLength: readerInteger(row, 'byte_length'),
      durationMs: readerInteger(row, 'duration_ms'),
    },
  };
}
