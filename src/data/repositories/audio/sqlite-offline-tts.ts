import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import {
  defaultOfflineSettings,
  offlineModels,
  offlineVoices,
} from '@/domain/entities/audio/offline-tts';
import type {
  OfflineJob,
  OfflineJobState,
} from '@/domain/entities/audio/offline-tts';
import type { MaterialScope } from '@/domain/entities/material/material';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type {
  AudioResult,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { OfflineSpeechRepository } from '@/domain/services/offline-tts-ports';

const right = <T>(value: T) => ({ kind: 'right', value } as const);
const jobColumns = 'id, material_id, content_version, model, voice, state';
const states: OfflineJobState[] = [
  'queued',
  'running',
  'paused',
  'cancelled',
  'interrupted',
  'failed',
  'completed',
];

function modelId(value: unknown) {
  const model = offlineModels.find(item => item === value);
  if (!model) throw new Error('Unknown offline speech model.');
  return model;
}

function voiceId(value: unknown) {
  const voice = offlineVoices.find(item => item === value);
  if (!voice) throw new Error('Unknown offline speech voice.');
  return voice;
}

function asJob(row: SqliteRow): OfflineJob {
  const state = states.find(item => item === row.state);
  if (!state) throw new Error('Unknown offline speech job state.');
  return {
    id: String(readerInteger(row, 'id')),
    materialId: readerText(row, 'material_id'),
    contentVersion: readerInteger(row, 'content_version'),
    config: { model: modelId(row.model), voice: voiceId(row.voice) },
    state,
  };
}

export function createSqliteOfflineTts(
  database: SqliteDatabase,
  { ownerId, languageProfileId }: MaterialScope,
): OfflineSpeechRepository {
  async function execute<T>(
    action: (db: SqliteExecutor) => Promise<AudioResult<T>>,
  ) {
    try {
      return await action(database);
    } catch {
      return audioFailure('storage');
    }
  }

  async function transaction<T>(
    action: (db: SqliteExecutor) => Promise<AudioResult<T>>,
  ) {
    try {
      let result: AudioResult<T> | undefined;
      await database.transaction(async db => {
        result = await action(db);
      });
      return result ?? audioFailure('storage');
    } catch {
      return audioFailure('storage');
    }
  }

  function materialVersion(
    db: SqliteExecutor,
    materialId: string,
    version: number,
  ) {
    return db.execute(
      `SELECT id FROM materials WHERE owner_id = ? AND language_profile_id = ? AND id = ?
        AND content_version = ? AND archived = 0 AND deleted_at IS NULL`,
      [ownerId, languageProfileId, materialId, version],
    );
  }

  function currentSource(
    db: SqliteExecutor,
    source: SampleAudioSource,
    historical = false,
  ) {
    return db.execute(
      `SELECT s.text FROM segments s JOIN materials m ON m.owner_id = s.owner_id AND m.id = s.material_id
       WHERE s.owner_id = ? AND s.material_id = ? AND s.content_version = ? AND s.id = ?
         AND s.deleted_at IS NULL AND m.language_profile_id = ? AND m.deleted_at IS NULL
         AND (? = 1 OR (m.archived = 0 AND m.content_version = s.content_version))`,
      [
        ownerId,
        source.materialId,
        source.contentVersion,
        source.segmentId,
        languageProfileId,
        Number(historical),
      ],
    );
  }

  return {
    settings: () =>
      execute(async db => {
        const {
          rows: [row],
        } = await db.execute(
          'SELECT model, voice FROM offline_tts_settings WHERE owner_id = ?',
          [ownerId],
        );
        return right(
          row
            ? {
                model: row.model === null ? null : modelId(row.model),
                voice: voiceId(row.voice),
              }
            : defaultOfflineSettings,
        );
      }),
    saveSettings: settings =>
      execute(async db => {
        await db.execute(
          `INSERT INTO offline_tts_settings (owner_id, model, voice) VALUES (?, ?, ?)
         ON CONFLICT(owner_id) DO UPDATE SET model = excluded.model, voice = excluded.voice`,
          [
            ownerId,
            settings.model === null ? null : modelId(settings.model),
            voiceId(settings.voice),
          ],
        );
        return right(undefined);
      }),
    activeJob: (materialId, version) =>
      execute(async db => {
        const {
          rows: [row],
        } = await db.execute(
          `SELECT ${jobColumns} FROM offline_tts_jobs WHERE owner_id = ? AND material_id = ?
         AND content_version = ? AND active = 1`,
          [ownerId, materialId, version],
        );
        return right(row ? asJob(row) : null);
      }),
    currentSource: (source, historical) =>
      execute(async db => {
        const {
          rows: [row],
        } = await currentSource(db, source, historical);
        return row?.text === source.text
          ? right(undefined)
          : audioFailure('stale');
      }),
    startJob: (config, items) =>
      transaction(async db => {
        const first = items[0]?.source;
        if (!first) return audioFailure('offlineInvalidText');
        const { materialId, contentVersion } = first;
        const {
          rows: [material],
        } = await materialVersion(db, materialId, contentVersion);
        if (!material) return audioFailure('stale');
        const { rows: segments } = await db.execute(
          `SELECT id, text FROM segments WHERE owner_id = ? AND material_id = ? AND content_version = ?
         AND deleted_at IS NULL ORDER BY order_index`,
          [ownerId, materialId, contentVersion],
        );
        if (
          segments.length !== items.length ||
          items.some(
            ({ source }, index) =>
              source.materialId !== materialId ||
              source.contentVersion !== contentVersion ||
              source.segmentId !== segments[index]?.id ||
              source.text !== segments[index]?.text,
          )
        )
          return audioFailure('stale');

        await db.execute(
          'UPDATE offline_tts_jobs SET active = 0 WHERE owner_id = ? AND material_id = ? AND content_version = ? AND active = 1',
          [ownerId, materialId, contentVersion],
        );
        const {
          rows: [row],
        } = await db.execute(
          `INSERT INTO offline_tts_jobs (owner_id, material_id, content_version, model, voice, state, active)
         VALUES (?, ?, ?, ?, ?, 'running', 1)
         ON CONFLICT (owner_id, material_id, content_version, model, voice)
         DO UPDATE SET active = 1, state = 'running' RETURNING ${jobColumns}`,
          [ownerId, materialId, contentVersion, config.model, config.voice],
        );
        const job = asJob(row);
        for (const { source, cacheKey } of items) {
          await db.execute(
            `INSERT INTO offline_tts_items (job_id, owner_id, segment_id, cache_key) VALUES (?, ?, ?, ?)
           ON CONFLICT (job_id, segment_id) DO UPDATE SET cache_key = excluded.cache_key`,
            [Number(job.id), ownerId, source.segmentId, cacheKey],
          );
        }
        return right(job);
      }),
    updateJob: (job, state) =>
      execute(async db => {
        const { rows } = await db.execute(
          'UPDATE offline_tts_jobs SET state = ? WHERE owner_id = ? AND id = ? AND active = 1 RETURNING id',
          [state, ownerId, Number(job.id)],
        );
        return rows.length === 1 ? right(undefined) : audioFailure('stale');
      }),
    asset: cacheKey =>
      execute(async db => {
        const {
          rows: [row],
        } = await db.execute(
          'SELECT file_id, checksum, byte_length, duration_ms FROM offline_tts_assets WHERE owner_id = ? AND cache_key = ?',
          [ownerId, cacheKey],
        );
        return right(
          row
            ? {
                cacheKey,
                fileId: readerText(row, 'file_id'),
                checksum: readerText(row, 'checksum'),
                byteLength: readerInteger(row, 'byte_length'),
                durationMs: readerInteger(row, 'duration_ms'),
              }
            : null,
        );
      }),
    saveAsset: asset =>
      execute(async db => {
        await db.execute(
          `INSERT INTO offline_tts_assets (owner_id, cache_key, file_id, checksum, byte_length, duration_ms)
         VALUES (?, ?, ?, ?, ?, ?)`,
          [
            ownerId,
            asset.cacheKey,
            asset.fileId,
            asset.checksum,
            asset.byteLength,
            asset.durationMs,
          ],
        );
        return right(asset);
      }),
    markMissing: asset =>
      execute(async db => {
        await db.execute(
          'DELETE FROM offline_tts_assets WHERE owner_id = ? AND cache_key = ? AND file_id = ?',
          [ownerId, asset.cacheKey, asset.fileId],
        );
        return right(undefined);
      }),
    bindClip: (clip, cacheKey, source) =>
      transaction(async db => {
        if (source) {
          const {
            rows: [row],
          } = await currentSource(db, source);
          if (row?.text !== source.text) return audioFailure('stale');
        } else if (clip.kind === 'vocabulary' || clip.kind === 'example') {
          const {
            rows: [row],
          } = await db.execute(
            clip.kind === 'vocabulary'
              ? 'SELECT surface_form AS text FROM vocabulary WHERE owner_id = ? AND id = ? AND deleted_at IS NULL'
              : 'SELECT example AS text FROM vocabulary_senses WHERE owner_id = ? AND id = ? AND deleted_at IS NULL',
            [ownerId, clip.ref],
          );
          if (row?.text !== clip.text) return audioFailure('stale');
        }
        await db.execute(
          'INSERT OR IGNORE INTO offline_tts_clip_bindings (owner_id, kind, ref, cache_key) VALUES (?, ?, ?, ?)',
          [ownerId, clip.kind, clip.ref, cacheKey],
        );
        return right(undefined);
      }),
    listLessons: () =>
      execute(async db => {
        const { rows } = await db.execute(
          `WITH lesson_assets AS (
           SELECT jobs.material_id, item.cache_key FROM offline_tts_jobs jobs
           JOIN offline_tts_items item ON item.job_id = jobs.id WHERE jobs.owner_id = ?
           UNION
           SELECT substr(ref, 1, instr(ref, ':') - 1), cache_key
           FROM offline_tts_clip_bindings WHERE owner_id = ? AND kind = 'sentence'
         )
         SELECT m.id, m.title, m.content_version,
           (SELECT count(DISTINCT item.segment_id) FROM offline_tts_jobs jobs
            JOIN offline_tts_items item ON item.job_id = jobs.id
            JOIN offline_tts_assets a ON a.cache_key = item.cache_key AND a.owner_id = jobs.owner_id
            WHERE jobs.owner_id = m.owner_id AND jobs.material_id = m.id
              AND jobs.content_version = m.content_version AND jobs.active = 1) AS sentences,
           COALESCE(sum(CASE WHEN
             EXISTS (SELECT 1 FROM lesson_assets other WHERE other.cache_key = la.cache_key AND other.material_id <> m.id)
             OR EXISTS (SELECT 1 FROM offline_tts_clip_bindings clips
               WHERE clips.owner_id = m.owner_id AND clips.cache_key = la.cache_key AND clips.kind <> 'sentence')
             THEN 0 ELSE a.byte_length END), 0) AS bytes
         FROM materials m JOIN lesson_assets la ON la.material_id = m.id
         LEFT JOIN offline_tts_assets a ON a.owner_id = m.owner_id AND a.cache_key = la.cache_key
         WHERE m.owner_id = ? AND m.language_profile_id = ? AND m.deleted_at IS NULL
         GROUP BY m.id, m.title, m.content_version ORDER BY m.title`,
          [ownerId, ownerId, ownerId, languageProfileId],
        );
        return right(
          rows.map(row => ({
            id: readerText(row, 'id'),
            title: readerText(row, 'title'),
            contentVersion: readerInteger(row, 'content_version'),
            bytes: readerInteger(row, 'bytes'),
            sentences: readerInteger(row, 'sentences'),
          })),
        );
      }),
    storage: () =>
      execute(async db => {
        const {
          rows: [row],
        } = await db.execute(
          'SELECT COALESCE(sum(byte_length), 0) AS bytes FROM offline_tts_assets WHERE owner_id = ?',
          [ownerId],
        );
        return right({ audioBytes: readerInteger(row, 'bytes') });
      }),
    deleteLesson: materialId =>
      transaction(async db => {
        await db.execute(
          'DELETE FROM offline_tts_jobs WHERE owner_id = ? AND material_id = ?',
          [ownerId, materialId],
        );
        await db.execute(
          "DELETE FROM offline_tts_clip_bindings WHERE owner_id = ? AND kind = 'sentence' AND substr(ref, 1, ?) = ?",
          [ownerId, materialId.length + 1, `${materialId}:`],
        );
        return right(undefined);
      }),
    collect: () =>
      transaction(async db => {
        await db.execute(
          `DELETE FROM offline_tts_clip_bindings AS clip WHERE owner_id = ? AND (
             (kind = 'vocabulary' AND NOT EXISTS (
               SELECT 1 FROM vocabulary v WHERE v.owner_id = clip.owner_id AND v.id = clip.ref AND v.deleted_at IS NULL
             )) OR (kind = 'example' AND NOT EXISTS (
               SELECT 1 FROM vocabulary_senses s WHERE s.owner_id = clip.owner_id AND s.id = clip.ref AND s.deleted_at IS NULL
             )) OR (kind = 'sentence' AND NOT EXISTS (
               SELECT 1 FROM segments s JOIN materials m ON m.owner_id = s.owner_id AND m.id = s.material_id
               WHERE s.owner_id = clip.owner_id AND s.material_id || ':' || s.id = clip.ref
                 AND s.deleted_at IS NULL AND m.deleted_at IS NULL
             ))
          )`,
          [ownerId],
        );
        await db.execute(
          `DELETE FROM offline_tts_assets AS asset WHERE owner_id = ?
         AND NOT EXISTS (SELECT 1 FROM offline_tts_items item WHERE item.owner_id = asset.owner_id AND item.cache_key = asset.cache_key)
         AND NOT EXISTS (SELECT 1 FROM offline_tts_clip_bindings clip WHERE clip.owner_id = asset.owner_id AND clip.cache_key = asset.cache_key)`,
          [ownerId],
        );
        const { rows } = await db.execute(
          'SELECT file_id FROM offline_tts_garbage',
        );
        return right(rows.map(row => readerText(row, 'file_id')));
      }),
    clearedFiles: fileIds =>
      transaction(async db => {
        for (const id of fileIds) {
          await db.execute(
            'DELETE FROM offline_tts_garbage WHERE file_id = ?',
            [id],
          );
        }
        return right(undefined);
      }),
  };
}
