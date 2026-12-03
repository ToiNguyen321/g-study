import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import {
  audioFailure,
  sampleAudioModel,
} from '@/domain/entities/audio/sample-audio';
import type {
  AudioResult,
  SampleAudioAsset,
} from '@/domain/entities/audio/sample-audio';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  AudioCacheAddress,
  SampleAudioRepository,
} from '@/domain/services/audio-ports';
import {
  chunkSpeechText,
  maxSpeechChunkLength,
  speechSentenceSeparator,
} from '@/domain/use-cases/audio/chunk-text';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

const pathPattern = /^reference-audio\/([a-f0-9-]{36})\.wav$/;

function fileId(row: SqliteRow) {
  const path = readerText(row, 'relative_path');
  const valid = pathPattern.exec(path);
  if (!valid) throw new Error('Invalid reference audio path.');
  return valid[1];
}

function mapAsset(row: SqliteRow): SampleAudioAsset {
  return {
    fileId: fileId(row),
    checksum: readerText(row, 'checksum'),
    byteLength: readerInteger(row, 'byte_length'),
    durationMs: readerInteger(row, 'duration_ms'),
  };
}

export function createSqliteSampleAudio(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): SampleAudioRepository {
  async function transaction<T>(
    work: (db: SqliteExecutor) => Promise<AudioResult<T>>,
  ) {
    try {
      let result: AudioResult<T> | undefined;
      await database.transaction(async db => {
        result = await work(db);
      });
      return result ?? audioFailure('storage');
    } catch {
      return audioFailure('storage');
    }
  }

  async function matchesSegment(
    db: SqliteExecutor,
    { source }: AudioCacheAddress,
    historical = false,
  ) {
    const { materialId, segmentId, contentVersion, text, article } = source;
    if (article && article.partIndex === undefined) {
      if (
        text.length > maxSpeechChunkLength ||
        article.lastSegmentId === segmentId
      )
        return false;
      const { rows } = await db.execute(
        `SELECT s.id, s.text FROM segments start_segment
         JOIN materials m ON m.owner_id = start_segment.owner_id AND m.id = start_segment.material_id
         JOIN segments end_segment ON end_segment.owner_id = start_segment.owner_id
          AND end_segment.material_id = start_segment.material_id
          AND end_segment.content_version = start_segment.content_version AND end_segment.id = ?
         JOIN segments s ON s.owner_id = start_segment.owner_id AND s.material_id = start_segment.material_id
          AND s.content_version = start_segment.content_version
          AND s.order_index BETWEEN start_segment.order_index AND end_segment.order_index
         WHERE start_segment.owner_id = ? AND start_segment.material_id = ?
          AND start_segment.content_version = ? AND start_segment.id = ?
          AND start_segment.deleted_at IS NULL AND end_segment.deleted_at IS NULL AND s.deleted_at IS NULL
          AND m.language_profile_id = ? AND m.deleted_at IS NULL
          AND (? = 1 OR (m.archived = 0 AND m.content_version = start_segment.content_version))
         ORDER BY s.order_index`,
        [
          article.lastSegmentId,
          scope.ownerId,
          materialId,
          contentVersion,
          segmentId,
          scope.languageProfileId,
          Number(historical),
        ],
      );
      return (
        rows.length > 1 &&
        rows[0].id === segmentId &&
        rows.at(-1)?.id === article.lastSegmentId &&
        rows
          .map(row => readerText(row, 'text'))
          .join(speechSentenceSeparator) === text
      );
    }
    const { rows } = await db.execute(
      `SELECT s.text FROM segments s JOIN materials m ON m.owner_id = s.owner_id AND m.id = s.material_id
       WHERE s.owner_id = ? AND s.material_id = ? AND s.content_version = ? AND s.id = ?
         AND s.deleted_at IS NULL AND m.language_profile_id = ? AND m.deleted_at IS NULL
         AND (? = 1 OR (m.archived = 0 AND m.content_version = s.content_version))`,
      [
        scope.ownerId,
        materialId,
        contentVersion,
        segmentId,
        scope.languageProfileId,
        Number(historical),
      ],
    );
    const original = rows[0]?.text;
    if (!article) return original === text;
    const partIndex = article.partIndex;
    return (
      article.lastSegmentId === segmentId &&
      typeof original === 'string' &&
      original.length > maxSpeechChunkLength &&
      partIndex !== undefined &&
      Number.isInteger(partIndex) &&
      partIndex >= 0 &&
      chunkSpeechText(original)[partIndex] === text
    );
  }

  return {
    read(address, historical) {
      return transaction(async db => {
        if (!(await matchesSegment(db, address, historical)))
          return audioFailure('stale');
        const {
          rows: [row],
        } = await db.execute(
          `SELECT relative_path, checksum, byte_length, duration_ms FROM audio_assets
           WHERE owner_id = ? AND cache_key = ? AND status = 'ready' AND deleted_at IS NULL`,
          [scope.ownerId, address.cacheKey],
        );
        return success(row ? mapAsset(row) : null);
      });
    },
    markMissing(address, asset) {
      return transaction(async db => {
        await db.execute(
          `UPDATE audio_assets SET status = 'missing', updated_at = ?, revision = revision + 1
           WHERE owner_id = ? AND cache_key = ? AND relative_path = ? AND status = 'ready' AND deleted_at IS NULL`,
          [
            now().toISOString(),
            scope.ownerId,
            address.cacheKey,
            `reference-audio/${asset.fileId}.wav`,
          ],
        );
        return success(undefined);
      });
    },
    save(address, asset) {
      return transaction(async db => {
        if (!(await matchesSegment(db, address))) return audioFailure('stale');
        const {
          rows: [existing],
        } = await db.execute(
          `SELECT relative_path, status, checksum, byte_length, duration_ms
           FROM audio_assets WHERE owner_id = ? AND cache_key = ? AND deleted_at IS NULL`,
          [scope.ownerId, address.cacheKey],
        );
        if (existing?.status === 'ready') {
          return success({
            asset: mapAsset(existing),
            removeFileId: asset.fileId,
          });
        }
        const { materialId, contentVersion, segmentId } = address.source;
        const timestamp = now().toISOString();
        await db.execute(
          `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind,
               mime_type, relative_path, byte_length, duration_ms, status,
               text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'reference', 'audio/wav', ?, ?, ?, 'ready', ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(owner_id, cache_key) WHERE deleted_at IS NULL DO UPDATE SET
               relative_path = excluded.relative_path, byte_length = excluded.byte_length,
               duration_ms = excluded.duration_ms, checksum = excluded.checksum, status = 'ready',
               updated_at = excluded.updated_at, revision = audio_assets.revision + 1`,
          [
            asset.fileId,
            scope.ownerId,
            materialId,
            segmentId,
            contentVersion,
            `reference-audio/${asset.fileId}.wav`,
            asset.byteLength,
            asset.durationMs,
            address.textHash,
            address.cacheKey,
            address.locale,
            address.voice,
            sampleAudioModel,
            asset.checksum,
            timestamp,
            timestamp,
          ],
        );
        return success({
          asset,
          removeFileId: existing ? fileId(existing) : null,
        });
      });
    },
  };
}
