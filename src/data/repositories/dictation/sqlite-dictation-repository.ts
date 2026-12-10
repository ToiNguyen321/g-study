import { notifyStudyProgress } from '@/domain/analytics/progress-events';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import {
  mapDictationAssessment,
  mapDictationAttempt,
} from '@/data/mappers/dictation/dictation-mapper';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import {
  dictationAlgorithm,
  dictationFailure,
  dictationVersion,
} from '@/domain/entities/dictation/dictation';
import type {
  DictationAttempt,
  DictationResult,
} from '@/domain/entities/dictation/dictation';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type { DictationRepository } from '@/domain/repositories/dictation-repository';

const attemptColumns =
  'id, material_id, content_version, segment_id, revision, user_answer, reference_text, status, transcript_revealed';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

export function createSqliteDictationRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): DictationRepository {
  const { ownerId, languageProfileId } = scope;

  async function transact<T>(
    action: (executor: SqliteExecutor) => Promise<DictationResult<T>>,
    notify = false,
  ) {
    try {
      let result: DictationResult<T> | undefined;
      await database.transaction(async executor => {
        result = await action(executor);
      });
      if (notify && result?.kind === 'right')
        notifyStudyProgress({ ownerId, languageProfileId });
      return result ?? dictationFailure('storage');
    } catch {
      return dictationFailure('storage');
    }
  }

  async function currentText(
    executor: SqliteExecutor,
    location: ReaderLocation,
  ) {
    const {
      rows: [row],
    } = await executor.execute(
      `SELECT s.text FROM segments s
       JOIN materials m ON m.owner_id = s.owner_id AND m.id = s.material_id AND m.content_version = s.content_version
       WHERE s.owner_id = ? AND s.material_id = ? AND s.content_version = ? AND s.id = ?
         AND m.language_profile_id = ? AND m.archived = 0 AND m.deleted_at IS NULL AND s.deleted_at IS NULL`,
      [
        ownerId,
        location.materialId,
        location.contentVersion,
        location.segmentId,
        languageProfileId,
      ],
    );
    return row ? readerText(row, 'text') : null;
  }

  async function lookup(executor: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await executor.execute(
      `SELECT ${attemptColumns} FROM practice_attempts
       WHERE owner_id = ? AND id = ? AND type = 'dictation' AND status IN ('draft', 'submitted')
         AND deleted_at IS NULL AND session_id IN (
           SELECT id FROM practice_sessions WHERE owner_id = ? AND language_profile_id = ?
         )`,
      [ownerId, id, ownerId, languageProfileId],
    );
    return row ? mapDictationAttempt(row) : null;
  }

  async function updateDraft(
    executor: SqliteExecutor,
    attempt: DictationAttempt,
    answer: string,
    revealed: boolean,
    submitted: boolean,
    timestamp: string,
  ) {
    const {
      rows: [row],
    } = await executor.execute(
      `UPDATE practice_attempts
       SET user_answer = ?, transcript_revealed = ?, status = ?, updated_at = ?, revision = revision + 1
       WHERE owner_id = ? AND id = ? AND status = 'draft' AND revision = ?
       RETURNING ${attemptColumns}`,
      [
        answer,
        Number(revealed),
        submitted ? 'submitted' : 'draft',
        timestamp,
        ownerId,
        attempt.id,
        attempt.revision,
      ],
    );
    return row
      ? success(mapDictationAttempt(row))
      : dictationFailure('conflict');
  }

  return {
    open(location, language, repeat) {
      return transact(async executor => {
        const text = await currentText(executor, location);
        if (text === null) return dictationFailure('stale');
        const { materialId, contentVersion, segmentId } = location;
        const segmentKey = [ownerId, materialId, contentVersion, segmentId];
        const {
          rows: [previous],
        } = await executor.execute(
          `SELECT ${attemptColumns} FROM practice_attempts
           WHERE owner_id = ? AND material_id = ? AND content_version = ? AND segment_id = ?
             AND type = 'dictation' AND source_language = ? AND target_language = ? AND deleted_at IS NULL
             AND (status = 'draft' OR (status = 'submitted' AND ? = 0))
           ORDER BY status = 'draft' DESC, updated_at DESC, id DESC LIMIT 1`,
          [...segmentKey, language, language, Number(repeat)],
        );
        if (previous) return success(mapDictationAttempt(previous));
        const timestamp = now().toISOString();
        const {
          rows: [session],
        } = await executor.execute(
          `INSERT INTO practice_sessions (owner_id, language_profile_id, material_id, type, created_at, started_at)
           VALUES (?, ?, ?, 'dictation', ?, ?) RETURNING id`,
          [ownerId, languageProfileId, materialId, timestamp, timestamp],
        );
        const {
          rows: [row],
        } = await executor.execute(
          `INSERT INTO practice_attempts
             (owner_id, material_id, content_version, segment_id, source_language, target_language,
              session_id, type, reference_text, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'dictation', ?, 'draft', ?, ?) RETURNING ${attemptColumns}`,
          [
            ...segmentKey,
            language,
            language,
            readerText(session, 'id'),
            text,
            timestamp,
            timestamp,
          ],
        );
        return success(mapDictationAttempt(row));
      });
    },
    edit(original, change) {
      return transact(async executor => {
        const attempt = await lookup(executor, original.id);
        if (!attempt) return dictationFailure('notFound');
        if (
          attempt.status !== 'draft' ||
          attempt.revision !== original.revision
        )
          return dictationFailure('conflict');
        if ((await currentText(executor, attempt)) === null)
          return dictationFailure('stale');
        const answer = change.answer ?? attempt.userAnswer;
        const revealed = change.reveal === true || attempt.transcriptRevealed;
        return answer === attempt.userAnswer &&
          revealed === attempt.transcriptRevealed
          ? success(attempt)
          : updateDraft(
              executor,
              attempt,
              answer,
              revealed,
              false,
              now().toISOString(),
            );
      });
    },
    submit(original, answer, score, usedHelp) {
      return transact(async executor => {
        const attempt = await lookup(executor, original.id);
        if (!attempt) return dictationFailure('notFound');
        if (attempt.status === 'submitted') {
          return attempt.userAnswer === answer
            ? success(attempt)
            : dictationFailure('conflict');
        }
        if (
          attempt.revision !== original.revision ||
          attempt.referenceText !== original.referenceText
        ) {
          return dictationFailure('conflict');
        }
        if ((await currentText(executor, attempt)) === null)
          return dictationFailure('stale');
        const timestamp = now().toISOString();
        const submitted = await updateDraft(
          executor,
          attempt,
          answer,
          usedHelp || attempt.transcriptRevealed,
          true,
          timestamp,
        );
        if (submitted.kind === 'left') return submitted;
        await executor.execute(
          `INSERT INTO assessments (owner_id, attempt_id, created_at, provider, model, prompt_version, schema_version,
            summary, score, metrics, errors, suggestions)
           VALUES (?, ?, ?, 'local', ?, ?, 1, 'dictation-text-match', ?, ?, ?, '[]')`,
          [
            ownerId,
            attempt.id,
            timestamp,
            dictationAlgorithm,
            dictationVersion,
            score.score,
            JSON.stringify({
              distance: score.distance,
              referenceTokens: score.referenceTokens,
            }),
            JSON.stringify(score.edits),
          ],
        );
        await executor.execute(
          `UPDATE practice_sessions SET ended_at = ? WHERE owner_id = ?
           AND id = (SELECT session_id FROM practice_attempts WHERE owner_id = ? AND id = ?)`,
          [timestamp, ownerId, ownerId, attempt.id],
        );
        return submitted;
      }, true);
    },
    readResult(id) {
      return transact(async executor => {
        const attempt = await lookup(executor, id);
        if (!attempt || attempt.status !== 'submitted')
          return dictationFailure('notFound');
        const {
          rows: [row],
        } = await executor.execute(
          `SELECT id, prompt_version, score, metrics, errors FROM assessments
           WHERE owner_id = ? AND attempt_id = ? AND provider = 'local' AND model = ? AND schema_version = 1
           ORDER BY created_at DESC, id DESC LIMIT 1`,
          [ownerId, id, dictationAlgorithm],
        );
        return row
          ? success({ attempt, assessment: mapDictationAssessment(row) })
          : dictationFailure('storage');
      });
    },
    history(materialId, offset, limit) {
      return transact(async executor => {
        const { rows } = await executor.execute(
          `SELECT a.id, a.updated_at, s.order_index FROM practice_attempts a
           JOIN practice_sessions p ON p.owner_id = a.owner_id AND p.id = a.session_id
           JOIN segments s ON s.owner_id = a.owner_id AND s.material_id = a.material_id
             AND s.content_version = a.content_version AND s.id = a.segment_id
           WHERE a.owner_id = ? AND p.language_profile_id = ? AND a.material_id = ?
             AND a.type = 'dictation' AND a.status = 'submitted' AND a.deleted_at IS NULL
           ORDER BY a.updated_at DESC, a.id DESC LIMIT ? OFFSET ?`,
          [ownerId, languageProfileId, materialId, limit + 1, offset],
        );
        return success({
          items: rows.slice(0, limit).map(row => ({
            id: readerText(row, 'id'),
            updatedAt: readerText(row, 'updated_at'),
            sentence: readerInteger(row, 'order_index') + 1,
          })),
          hasMore: rows.length > limit,
        });
      });
    },
    practiceKind(id) {
      return transact(async executor => {
        const {
          rows: [row],
        } = await executor.execute(
          `SELECT a.type FROM practice_attempts a JOIN practice_sessions s
           ON s.owner_id = a.owner_id AND s.id = a.session_id
           WHERE a.owner_id = ? AND s.language_profile_id = ? AND a.id = ?
             AND a.status = 'submitted' AND a.deleted_at IS NULL`,
          [ownerId, languageProfileId, id],
        );
        return row?.type === 'translation' ||
          row?.type === 'dictation' ||
          row?.type === 'speaking'
          ? success(row.type)
          : dictationFailure('notFound');
      });
    },
  };
}
