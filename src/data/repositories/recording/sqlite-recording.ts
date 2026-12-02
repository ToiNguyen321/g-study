import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import { recordingFailure } from '@/domain/entities/recording/recording';
import type { RecordingResult } from '@/domain/entities/recording/recording';
import type { RecordingStore } from '@/domain/services/recording-ports';

function fileId(row: SqliteRow) {
  const id = readerText(row, 'id');
  if (readerText(row, 'relative_path') !== `recordings/${id}.m4a`) {
    throw new Error('Invalid recording path.');
  }
  return id;
}

export function createSqliteRecording(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): RecordingStore {
  const { ownerId, languageProfileId } = scope;
  function key(location: ReaderLocation) {
    return [
      ownerId,
      location.materialId,
      location.contentVersion,
      location.segmentId,
    ];
  }

  async function transaction<T>(
    work: (db: SqliteExecutor) => Promise<RecordingResult<T>>,
  ) {
    try {
      let result: RecordingResult<T> | undefined;
      await database.transaction(async db => {
        result = await work(db);
      });
      return result ?? recordingFailure('storage');
    } catch {
      return recordingFailure('storage');
    }
  }

  async function current(db: SqliteExecutor, location: ReaderLocation) {
    const { rows } = await db.execute(
      `SELECT 1 FROM segments s JOIN materials m ON m.owner_id = s.owner_id
         AND m.id = s.material_id AND m.content_version = s.content_version
       WHERE s.owner_id = ? AND s.material_id = ? AND s.content_version = ? AND s.id = ?
         AND m.language_profile_id = ? AND m.archived = 0 AND m.deleted_at IS NULL AND s.deleted_at IS NULL`,
      [...key(location), languageProfileId],
    );
    return rows.length === 1;
  }

  async function draft(db: SqliteExecutor, location: ReaderLocation) {
    const {
      rows: [row],
    } = await db.execute(
      `SELECT a.id, a.relative_path, a.checksum, a.byte_length, a.duration_ms, d.speaking_mode
       FROM recording_drafts d JOIN audio_assets a ON a.owner_id = d.owner_id AND a.id = d.audio_asset_id
       WHERE d.owner_id = ? AND d.material_id = ? AND d.content_version = ? AND d.segment_id = ?
         AND a.kind = 'recording' AND a.deleted_at IS NULL`,
      key(location),
    );
    return row;
  }

  return {
    read(location) {
      return transaction(async db => {
        if (!(await current(db, location))) return recordingFailure('stale');
        const row = await draft(db, location);
        return {
          kind: 'right',
          value: row
            ? {
                mode:
                  row.speaking_mode === 'listenRepeat'
                    ? ('listenRepeat' as const)
                    : ('readAloud' as const),
                fileId: fileId(row),
                checksum: readerText(row, 'checksum'),
                durationMs: readerInteger(row, 'duration_ms'),
                byteLength: readerInteger(row, 'byte_length'),
              }
            : null,
        };
      });
    },
    replace(location, expectedId, asset, mode) {
      return transaction(async db => {
        if (!(await current(db, location))) return recordingFailure('stale');
        const previous = await draft(db, location);
        const previousId = previous ? fileId(previous) : null;
        if (previousId !== expectedId) return recordingFailure('conflict');
        const timestamp = now().toISOString();
        await db.execute(
          `INSERT INTO audio_assets (id, owner_id, material_id, content_version, segment_id, kind, mime_type,
            relative_path, byte_length, duration_ms, status, checksum, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'recording', 'audio/mp4', ?, ?, ?, 'ready', ?, ?, ?)`,
          [
            asset.fileId,
            ...key(location),
            `recordings/${asset.fileId}.m4a`,
            asset.byteLength,
            asset.durationMs,
            asset.checksum,
            timestamp,
            timestamp,
          ],
        );
        await db.execute(
          `INSERT INTO recording_drafts (owner_id, material_id, content_version, segment_id, audio_asset_id, speaking_mode)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (owner_id, material_id, content_version, segment_id) DO UPDATE SET audio_asset_id = excluded.audio_asset_id, speaking_mode = excluded.speaking_mode`,
          [...key(location), asset.fileId, mode],
        );
        if (previousId) {
          await db.execute(
            "DELETE FROM audio_assets WHERE owner_id = ? AND id = ? AND kind = 'recording'",
            [ownerId, previousId],
          );
        }
        return { kind: 'right', value: previousId };
      });
    },
  };
}
