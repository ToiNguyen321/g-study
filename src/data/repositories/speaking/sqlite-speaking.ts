import { notifyStudyProgress } from '@/domain/analytics/progress-events';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import { readerText } from '@/data/mappers/reader/reader-mapper';
import { mapTranslationAssessment } from '@/data/mappers/translation/translation-mapper';
import { mapSpeakingAttempt as mapAttempt } from '@/data/mappers/speaking/speaking-mapper';
import { speakingSnapshotQuery } from './snapshot-query';
import type { MaterialScope } from '@/domain/entities/material/material';
import { speakingFailure } from '@/domain/entities/speaking/speaking';
import type {
  SpeakingRepository,
  SpeakingResult,
} from '@/domain/entities/speaking/speaking';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

/** Atomically consumes the draft pointer and retains its file metadata for immutable history. */
export function createSqliteSpeaking(
  database: SqliteDatabase,
  { ownerId, languageProfileId }: MaterialScope,
  now: () => Date,
): SpeakingRepository {
  const select = speakingSnapshotQuery;
  async function transact<T>(
    work: (tx: SqliteExecutor) => Promise<SpeakingResult<T>>,
    notify = false,
  ): Promise<SpeakingResult<T>> {
    try {
      let result: SpeakingResult<T> | undefined;
      await database.transaction(async tx => {
        result = await work(tx);
      });
      if (notify && result?.kind === 'right')
        notifyStudyProgress({ ownerId, languageProfileId });
      return result ?? speakingFailure({ code: 'storage' });
    } catch {
      return speakingFailure({ code: 'storage' });
    }
  }
  async function stored(tx: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await tx.execute(`${select} AND p.id = ?`, [
      ownerId,
      languageProfileId,
      id,
    ]);
    return row ? mapAttempt(row) : null;
  }
  return {
    submit(location, fileId, mode, locale) {
      return transact(async tx => {
        const {
          rows: [existing],
        } = await tx.execute(`${select} AND p.recording_asset_id = ?`, [
          ownerId,
          languageProfileId,
          fileId,
        ]);
        if (existing) {
          const attempt = mapAttempt(existing);
          return attempt.materialId === location.materialId &&
            attempt.segmentId === location.segmentId &&
            attempt.contentVersion === location.contentVersion &&
            attempt.mode === mode
            ? success(attempt)
            : speakingFailure({ code: 'conflict' });
        }
        const {
          rows: [source],
        } = await tx.execute(
          `SELECT s.text FROM segments s JOIN materials m ON m.owner_id = s.owner_id AND m.id = s.material_id
            AND m.content_version = s.content_version
           JOIN recording_drafts d ON d.owner_id = s.owner_id AND d.material_id = s.material_id
            AND d.segment_id = s.id AND d.content_version = s.content_version
           JOIN audio_assets a ON a.owner_id = d.owner_id AND a.id = d.audio_asset_id
           WHERE s.owner_id = ? AND m.language_profile_id = ? AND s.material_id = ?
             AND s.content_version = ? AND s.id = ? AND d.audio_asset_id = ?
             AND m.archived = 0 AND m.deleted_at IS NULL AND s.deleted_at IS NULL
             AND a.kind = 'recording' AND a.status = 'ready' AND a.deleted_at IS NULL`,
          [
            ownerId,
            languageProfileId,
            location.materialId,
            location.contentVersion,
            location.segmentId,
            fileId,
          ],
        );
        if (!source) return speakingFailure({ code: 'stale' });
        const stamp = now().toISOString();
        const {
          rows: [session],
        } = await tx.execute(
          `INSERT INTO practice_sessions (owner_id, created_at, language_profile_id, material_id, type, started_at, ended_at)
           VALUES (?, ?, ?, ?, 'speaking', ?, ?) RETURNING id`,
          [
            ownerId,
            stamp,
            languageProfileId,
            location.materialId,
            stamp,
            stamp,
          ],
        );
        const {
          rows: [attempt],
        } = await tx.execute(
          `INSERT INTO practice_attempts (owner_id, created_at, updated_at, session_id, type, material_id, segment_id,
            content_version, source_language, target_language, reference_text, status, recording_asset_id, speaking_mode)
           VALUES (?, ?, ?, ?, 'speaking', ?, ?, ?, ?, ?, ?, 'submitted', ?, ?) RETURNING id`,
          [
            ownerId,
            stamp,
            stamp,
            readerText(session, 'id'),
            location.materialId,
            location.segmentId,
            location.contentVersion,
            locale,
            locale,
            readerText(source, 'text'),
            fileId,
            mode,
          ],
        );
        await tx.execute(
          `DELETE FROM recording_drafts WHERE owner_id = ? AND audio_asset_id = ?`,
          [ownerId, fileId],
        );
        const saved = await stored(tx, readerText(attempt, 'id'));
        if (!saved) throw new Error('Missing submitted speaking attempt.');
        return success(saved);
      }, true);
    },
    readResult(id) {
      return transact(async tx => {
        const attempt = await stored(tx, id);
        if (!attempt) return speakingFailure({ code: 'notFound' });
        const { rows } = await tx.execute(
          `SELECT id, created_at, provider, model, prompt_version, schema_version,
          summary, score, metrics, errors, corrected_text, transcript, suggestions FROM assessments
          WHERE owner_id = ? AND attempt_id = ? ORDER BY created_at DESC, id DESC`,
          [ownerId, id],
        );
        return success({
          attempt,
          assessments: rows.map(mapTranslationAssessment),
        });
      });
    },
    history(materialId, offset, limit) {
      return transact(async tx => {
        const { rows } = await tx.execute(
          `${select} AND p.material_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`,
          [ownerId, languageProfileId, materialId, limit + 1, offset],
        );
        return success({
          items: rows.slice(0, limit).map(mapAttempt),
          hasMore: rows.length > limit,
        });
      });
    },
    appendAssessment(id, { metadata, output }) {
      return transact(async tx => {
        if (!(await stored(tx, id)))
          return speakingFailure({ code: 'notFound' });
        const {
          rows: [row],
        } = await tx.execute(
          `INSERT INTO assessments (owner_id, attempt_id, created_at,
          provider, model, prompt_version, schema_version, summary, score, metrics, errors, corrected_text, transcript, suggestions)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id, created_at, provider, model,
          prompt_version, schema_version, summary, score, metrics, errors, corrected_text, transcript, suggestions`,
          [
            ownerId,
            id,
            now().toISOString(),
            metadata.provider,
            metadata.model,
            metadata.promptVersion,
            metadata.schemaVersion,
            output.summary,
            output.score,
            JSON.stringify(output.metrics),
            JSON.stringify(output.errors),
            output.correctedText ?? null,
            output.transcript ?? null,
            JSON.stringify(output.suggestions),
          ],
        );
        // Validate persisted output inside the transaction; a malformed assessment rolls back.
        return success(mapTranslationAssessment(row));
      });
    },
  };
}
