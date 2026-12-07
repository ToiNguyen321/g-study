import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';
import {
  pronunciationFailure,
  isPronunciationJobId,
} from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationResult } from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationRepository } from '@/domain/services/pronunciation';
import { mapSpeakingAttempt } from '@/data/mappers/speaking/speaking-mapper';
import { mapPronunciationAssessment } from '@/data/mappers/speaking/pronunciation-mapper';
import { parsePronunciationDetails } from '@/domain/use-cases/pronunciation/validation';

import { speakingSnapshotQuery } from './snapshot-query';

const columns =
  'id, created_at, provider, model, prompt_version, schema_version, summary, score, metrics, errors, corrected_text, transcript, suggestions, pronunciation_details, pronunciation_job_id';
const right = <T>(value: T) => ({ kind: 'right', value } as const);
const cancelledTransaction = Symbol('cancelled pronunciation commit');

/** Local acoustic persistence reuses F06 snapshots and the shared Assessment table.
 * No engine/file work occurs in a transaction. The commit fence is rechecked after
 * async reads so restore or source changes cannot publish a stale native callback.
 */
export function createSqlitePronunciation(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): PronunciationRepository {
  const { ownerId, languageProfileId } = scope;
  async function transact<T>(
    work: (tx: SqliteExecutor) => Promise<PronunciationResult<T>>,
  ): Promise<PronunciationResult<T>> {
    try {
      let result: PronunciationResult<T> | undefined;
      await database.transaction(async tx => {
        result = await work(tx);
      });
      return result ?? pronunciationFailure('storage');
    } catch (error) {
      return pronunciationFailure(
        error === cancelledTransaction ? 'cancelled' : 'storage',
      );
    }
  }
  async function stored(tx: SqliteExecutor, id: string, current: boolean) {
    const {
      rows: [row],
    } = await tx.execute(`${speakingSnapshotQuery} AND p.id = ?`, [
      ownerId,
      languageProfileId,
      id,
    ]);
    if (!row) return pronunciationFailure('missing');
    const attempt = mapSpeakingAttempt(row);
    if (current) {
      if (row.recording_status !== 'ready' || row.recording_deleted_at !== null)
        return pronunciationFailure('missing');
      const { rows } = await tx.execute(
        `SELECT 1 FROM materials m JOIN app_settings a ON a.owner_id=m.owner_id
        WHERE m.owner_id=? AND m.language_profile_id=? AND m.id=? AND m.content_version=?
          AND m.archived=0 AND m.deleted_at IS NULL AND a.active_language_profile_id=? AND a.deleted_at IS NULL`,
        [
          ownerId,
          languageProfileId,
          attempt.materialId,
          attempt.contentVersion,
          languageProfileId,
        ],
      );
      if (!rows.length) return pronunciationFailure('stale');
    }
    return right(attempt);
  }
  const sameAttempt = (a: SpeakingAttempt, b: SpeakingAttempt) =>
    a.id === b.id &&
    a.materialId === b.materialId &&
    a.segmentId === b.segmentId &&
    a.contentVersion === b.contentVersion &&
    a.referenceText === b.referenceText &&
    a.locale === b.locale &&
    a.mode === b.mode &&
    a.asset.fileId === b.asset.fileId &&
    a.asset.checksum === b.asset.checksum &&
    a.asset.byteLength === b.asset.byteLength &&
    a.asset.durationMs === b.asset.durationMs;

  return {
    readSubmitted: id => transact(tx => stored(tx, id, true)),
    list: id =>
      transact(async tx => {
        const snapshot = await stored(tx, id, false);
        if (snapshot.kind === 'left') return snapshot;
        const { rows } = await tx.execute(
          `SELECT ${columns} FROM assessments WHERE owner_id=? AND attempt_id=? AND pronunciation_details IS NOT NULL ORDER BY created_at DESC,id DESC`,
          [ownerId, id],
        );
        for (const row of rows) {
          const details: unknown = JSON.parse(
            String(row.pronunciation_details),
          );
          if (
            details &&
            typeof details === 'object' &&
            'version' in details &&
            typeof details.version === 'number' &&
            details.version > 1
          )
            return pronunciationFailure('unsupportedVersion');
        }
        return right(
          rows.map(row => mapPronunciationAssessment(row, snapshot.value)),
        );
      }),
    append: (input, canCommit) =>
      transact(async tx => {
        if (!canCommit()) return pronunciationFailure('cancelled');
        const { attempt, jobId, summary } = input;
        const details = parsePronunciationDetails(
          input.details,
          attempt.referenceText,
          attempt.asset.durationMs,
        );
        if (
          !isPronunciationJobId(jobId) ||
          !details ||
          !summary.trim() ||
          summary.length > 1000
        )
          return pronunciationFailure('invalidResult');
        const storedAttempt = await stored(tx, attempt.id, true);
        if (storedAttempt.kind === 'left') return storedAttempt;
        if (!sameAttempt(storedAttempt.value, attempt))
          return pronunciationFailure('stale');
        const serialized = JSON.stringify(details);
        const {
          rows: [existing],
        } = await tx.execute(
          `SELECT ${columns} FROM assessments WHERE owner_id=? AND attempt_id=? AND pronunciation_job_id=?`,
          [ownerId, attempt.id, jobId],
        );
        if (!canCommit()) return pronunciationFailure('cancelled');
        if (existing) {
          if (
            existing.pronunciation_details !== serialized ||
            existing.summary !== summary
          )
            return pronunciationFailure('conflict');
          return right(mapPronunciationAssessment(existing, attempt));
        }
        const {
          rows: [row],
        } = await tx.execute(
          `INSERT INTO assessments
        (owner_id,attempt_id,created_at,provider,model,prompt_version,schema_version,summary,score,metrics,errors,corrected_text,transcript,suggestions,pronunciation_job_id,pronunciation_details)
        VALUES (?,?,?,'pronunciada',?,?,1,?,?,?,'[]',NULL,NULL,'[]',?,?) RETURNING ${columns}`,
          [
            ownerId,
            attempt.id,
            now().toISOString(),
            details.artifactVersion,
            details.scoringVersion,
            summary,
            details.rawScores.overall * 100,
            JSON.stringify({ accuracy: details.rawScores.accuracy * 100 }),
            jobId,
            serialized,
          ],
        );
        if (!canCommit()) throw cancelledTransaction;
        // Mapping inside the transaction makes a malformed stored result roll back.
        return right(mapPronunciationAssessment(row, attempt));
      }),
  };
}
