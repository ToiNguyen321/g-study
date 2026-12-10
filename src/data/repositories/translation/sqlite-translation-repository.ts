import { notifyStudyProgress } from '@/domain/analytics/progress-events';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import {
  mapTranslation,
  mapTranslationAssessment,
  mapTranslationAttempt,
} from '@/data/mappers/translation/translation-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  LanguagePair,
  TranslationAttempt,
  TranslationDirection,
} from '@/domain/entities/translation/translation';
import type {
  TranslationError,
  TranslationRepository,
  TranslationResult,
} from '@/domain/repositories/translation-repository';

const translationColumns =
  'id, material_id, content_version, segment_id, source_language, target_language, revision, translated_text, origin, provider, model';
const attemptColumns =
  'id, material_id, content_version, segment_id, source_language, target_language, revision, reference_text, user_answer, status, updated_at';
const assessmentColumns =
  'id, created_at, provider, model, prompt_version, schema_version, summary, score, metrics, errors, corrected_text, transcript, suggestions';

function failure(code: Exclude<TranslationError['code'], 'ai'>) {
  return { kind: 'left', error: { code } } as const;
}

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

export function createSqliteTranslationRepository(
  database: SqliteDatabase,
  { ownerId, languageProfileId }: MaterialScope,
  now: () => Date,
): TranslationRepository {
  async function transact<T>(
    action: (transaction: SqliteExecutor) => Promise<TranslationResult<T>>,
    notify = false,
  ): Promise<TranslationResult<T>> {
    try {
      let result: TranslationResult<T> | undefined;
      await database.transaction(async transaction => {
        result = await action(transaction);
      });
      if (notify && result?.kind === 'right')
        notifyStudyProgress({ ownerId, languageProfileId });
      return result ?? failure('storage');
    } catch {
      return failure('storage');
    }
  }

  async function material(transaction: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await transaction.execute(
      `SELECT archived, content_version FROM materials
       WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND deleted_at IS NULL`,
      [ownerId, languageProfileId, id],
    );
    return row;
  }

  async function currentVersion(
    transaction: SqliteExecutor,
    location: Omit<ReaderLocation, 'segmentId'>,
  ) {
    const row = await material(transaction, location.materialId);
    if (!row) return failure('notFound');
    if (readerInteger(row, 'archived') === 1) return failure('archived');
    return readerInteger(row, 'content_version') === location.contentVersion
      ? success(undefined)
      : failure('stale');
  }

  function segmentParameters(location: ReaderLocation) {
    return [
      ownerId,
      location.materialId,
      location.contentVersion,
      location.segmentId,
    ];
  }

  async function currentSegment(
    transaction: SqliteExecutor,
    location: ReaderLocation,
  ) {
    const valid = await currentVersion(transaction, location);
    if (valid.kind === 'left') return valid;

    const {
      rows: [row],
    } = await transaction.execute(
      `SELECT text FROM segments WHERE owner_id = ? AND material_id = ?
       AND content_version = ? AND id = ? AND deleted_at IS NULL`,
      segmentParameters(location),
    );
    return row ? success(readerText(row, 'text')) : failure('notFound');
  }

  async function storedAttempt(transaction: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await transaction.execute(
      `SELECT ${attemptColumns} FROM practice_attempts
       WHERE owner_id = ? AND id = ? AND type = 'translation' AND status IN ('draft', 'submitted')
         AND deleted_at IS NULL
         AND session_id IN (SELECT id FROM practice_sessions WHERE owner_id = ? AND language_profile_id = ?)`,
      [ownerId, id, ownerId, languageProfileId],
    );
    return row ? mapTranslationAttempt(row) : null;
  }

  function open(
    location: ReaderLocation,
    forward: LanguagePair,
    direction: TranslationDirection,
    repeat: boolean,
  ) {
    return transact<TranslationAttempt>(async transaction => {
      const segment = await currentSegment(transaction, location);
      if (segment.kind === 'left') return segment;
      const backwards = direction === 'reverse';
      const source = backwards
        ? forward.targetLanguage
        : forward.sourceLanguage;
      const target = backwards
        ? forward.sourceLanguage
        : forward.targetLanguage;
      const key = [...segmentParameters(location), source, target];
      const {
        rows: [previous],
      } = await transaction.execute(
        `SELECT ${attemptColumns} FROM practice_attempts
         WHERE owner_id = ? AND material_id = ? AND content_version = ?
           AND segment_id = ? AND source_language = ? AND target_language = ?
           AND type = 'translation' AND deleted_at IS NULL
           AND (status = 'draft' OR (status = 'submitted' AND ? = 0))
         ORDER BY status = 'draft' DESC, updated_at DESC, id DESC LIMIT 1`,
        [...key, Number(repeat)],
      );
      if (previous) return success(mapTranslationAttempt(previous));

      let referenceText = segment.value;
      if (backwards) {
        const {
          rows: [translation],
        } = await transaction.execute(
          `SELECT translated_text FROM translations WHERE owner_id = ? AND material_id = ?
           AND content_version = ? AND segment_id = ? AND source_language = ? AND target_language = ?
           AND deleted_at IS NULL`,
          [
            ...segmentParameters(location),
            forward.sourceLanguage,
            forward.targetLanguage,
          ],
        );
        if (!translation) return failure('missingTranslation');
        referenceText = readerText(translation, 'translated_text');
      }

      const timestamp = now().toISOString();
      const {
        rows: [session],
      } = await transaction.execute(
        `INSERT INTO practice_sessions (owner_id, language_profile_id, material_id, type, created_at, started_at)
         VALUES (?, ?, ?, 'translation', ?, ?) RETURNING id`,
        [ownerId, languageProfileId, location.materialId, timestamp, timestamp],
      );
      const {
        rows: [attempt],
      } = await transaction.execute(
        `INSERT INTO practice_attempts
           (owner_id, material_id, content_version, segment_id, source_language, target_language,
            session_id, type, reference_text, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'translation', ?, 'draft', ?, ?) RETURNING ${attemptColumns}`,
        [
          ...key,
          readerText(session, 'id'),
          referenceText,
          timestamp,
          timestamp,
        ],
      );
      return success(mapTranslationAttempt(attempt));
    });
  }

  return {
    list(location, pair) {
      return transact(async transaction => {
        const valid = await currentVersion(transaction, location);
        if (valid.kind === 'left') return valid;
        const { rows } = await transaction.execute(
          `SELECT ${translationColumns} FROM translations
           WHERE owner_id = ? AND material_id = ? AND content_version = ?
             AND source_language = ? AND target_language = ? AND deleted_at IS NULL`,
          [
            ownerId,
            location.materialId,
            location.contentVersion,
            pair.sourceLanguage,
            pair.targetLanguage,
          ],
        );
        return success(rows.map(mapTranslation));
      });
    },
    save(input) {
      return transact(async transaction => {
        const segment = await currentSegment(transaction, input);
        if (segment.kind === 'left') return segment;
        const timestamp = now().toISOString();
        const key = [
          ...segmentParameters(input),
          input.sourceLanguage,
          input.targetLanguage,
        ];
        const provenance = [
          input.origin,
          input.origin === 'ai' ? input.provider : null,
          input.origin === 'ai' ? input.model : null,
        ];
        const {
          rows: [row],
        } = input.original
          ? await transaction.execute(
              `UPDATE translations SET translated_text = ?, origin = ?, provider = ?, model = ?,
                 updated_at = ?, revision = revision + 1
               WHERE owner_id = ? AND material_id = ? AND content_version = ? AND segment_id = ?
                 AND source_language = ? AND target_language = ?
                 AND id = ? AND revision = ? AND deleted_at IS NULL RETURNING ${translationColumns}`,
              [
                input.text,
                ...provenance,
                timestamp,
                ...key,
                input.original.id,
                input.original.revision,
              ],
            )
          : await transaction.execute(
              `INSERT INTO translations
                 (owner_id, material_id, content_version, segment_id, source_language, target_language,
                  translated_text, origin, provider, model, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON CONFLICT (owner_id, material_id, content_version, source_language, target_language, segment_id)
                 WHERE deleted_at IS NULL DO NOTHING RETURNING ${translationColumns}`,
              [...key, input.text, ...provenance, timestamp, timestamp],
            );
        return row ? success(mapTranslation(row)) : failure('conflict');
      });
    },
    open,
    writeAttempt(original, answer, submit) {
      return transact(async transaction => {
        const attempt = await storedAttempt(transaction, original.id);
        if (!attempt) return failure('notFound');
        if (attempt.status === 'submitted') {
          return submit && attempt.userAnswer === answer
            ? success(attempt)
            : failure('conflict');
        }
        const valid = await currentSegment(transaction, attempt);
        if (valid.kind === 'left') return valid;
        if (attempt.revision !== original.revision) return failure('conflict');

        const timestamp = now().toISOString();
        const {
          rows: [row],
        } = await transaction.execute(
          `UPDATE practice_attempts SET user_answer = ?, status = ?, updated_at = ?, revision = revision + 1
           WHERE owner_id = ? AND id = ? AND status = 'draft' AND revision = ?
           RETURNING ${attemptColumns}`,
          [
            answer,
            submit ? 'submitted' : 'draft',
            timestamp,
            ownerId,
            attempt.id,
            attempt.revision,
          ],
        );
        if (!row) return failure('conflict');
        if (submit) {
          await transaction.execute(
            `UPDATE practice_sessions SET ended_at = ? WHERE owner_id = ?
             AND id = (SELECT session_id FROM practice_attempts WHERE owner_id = ? AND id = ?)`,
            [timestamp, ownerId, ownerId, attempt.id],
          );
        }
        return success(mapTranslationAttempt(row));
      }, submit);
    },
    history(id, offset, limit) {
      return transact(async transaction => {
        if (!(await material(transaction, id))) return failure('notFound');
        const { rows } = await transaction.execute(
          `SELECT id, updated_at, substr(reference_text, 1, 80) AS prompt_preview
           FROM practice_attempts WHERE owner_id = ? AND material_id = ?
             AND type = 'translation' AND status = 'submitted' AND deleted_at IS NULL
           ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
          [ownerId, id, limit + 1, offset],
        );
        return success({
          items: rows.slice(0, limit).map(row => ({
            id: readerText(row, 'id'),
            updatedAt: readerText(row, 'updated_at'),
            promptPreview: readerText(row, 'prompt_preview'),
          })),
          hasMore: rows.length > limit,
        });
      });
    },
    readResult(id) {
      return transact(async transaction => {
        const attempt = await storedAttempt(transaction, id);
        if (!attempt || attempt.status !== 'submitted')
          return failure('notFound');
        const { rows } = await transaction.execute(
          `SELECT ${assessmentColumns} FROM assessments WHERE owner_id = ? AND attempt_id = ?
           ORDER BY created_at DESC, id DESC`,
          [ownerId, id],
        );
        return success({
          attempt,
          assessments: rows.map(mapTranslationAssessment),
        });
      });
    },
    appendAssessment(id, { metadata, output }) {
      return transact(async transaction => {
        const attempt = await storedAttempt(transaction, id);
        if (!attempt || attempt.status !== 'submitted')
          return failure('notFound');
        const {
          rows: [row],
        } = await transaction.execute(
          `INSERT INTO assessments
             (owner_id, attempt_id, created_at, provider, model, prompt_version, schema_version,
              summary, score, metrics, errors, corrected_text, transcript, suggestions)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${assessmentColumns}`,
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
        return success(mapTranslationAssessment(row));
      });
    },
  };
}
