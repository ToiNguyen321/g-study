import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteParameter,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import {
  flag,
  optionalText,
} from '@/data/mappers/vocabulary/vocabulary-mapper';
import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import { assessmentErrorTypes } from '@/domain/entities/ai/ai';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  Mistake,
  MistakePracticeType,
  MistakeResult,
  MistakeStatus,
} from '@/domain/entities/mistake/mistake';
import {
  mistakeFailure,
  mistakePracticeTypes,
  mistakeStatuses,
} from '@/domain/entities/mistake/mistake';
import { speakingModes } from '@/domain/entities/speaking/speaking';
import type { MistakeRepository } from '@/domain/repositories/mistake-repository';
import { pronunciationMistake } from '@/domain/use-cases/pronunciation/feedback';
import { parsePronunciationDetails } from '@/domain/use-cases/pronunciation/validation';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

function parseIssueType(value: unknown): AssessmentIssue['type'] {
  const match = assessmentErrorTypes.find(item => item === value);
  if (!match) {
    throw new Error('Invalid mistake type.');
  }
  return match;
}

function parsePracticeType(value: unknown): MistakePracticeType {
  const match = mistakePracticeTypes.find(item => item === value);
  if (!match) {
    throw new Error('Invalid practice type.');
  }
  return match;
}

function parseMistakeStatus(value: unknown): MistakeStatus {
  const match = mistakeStatuses.find(item => item === value);
  if (!match) {
    throw new Error('Invalid mistake status.');
  }
  return match;
}

function extractErrorFromAssessment(
  practiceType: MistakePracticeType,
  rawErrors: string,
  errorIndex: number,
): {
  type: AssessmentIssue['type'];
  original: string;
  correction: string;
  explanation: string;
} | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawErrors);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || errorIndex < 0 || errorIndex >= parsed.length) {
    return null;
  }
  const entry: unknown = parsed[errorIndex];
  if (!entry || typeof entry !== 'object') {
    return null;
  }
  if (practiceType === 'dictation') {
    const item = entry as {
      kind?: unknown;
      expected?: unknown;
      actual?: unknown;
    };
    if (
      item.kind === 'missing' &&
      typeof item.expected === 'string' &&
      item.expected.length > 0
    ) {
      return {
        type: 'listening',
        original: '',
        correction: item.expected,
        explanation: 'Từ bị thiếu khi chép chính tả.',
      };
    }
    if (
      item.kind === 'extra' &&
      typeof item.actual === 'string' &&
      item.actual.length > 0
    ) {
      return {
        type: 'listening',
        original: item.actual,
        correction: '',
        explanation: 'Từ thừa khi chép chính tả.',
      };
    }
    if (
      item.kind === 'replacement' &&
      typeof item.expected === 'string' &&
      item.expected.length > 0 &&
      typeof item.actual === 'string' &&
      item.actual.length > 0
    ) {
      return {
        type: 'listening',
        original: item.actual,
        correction: item.expected,
        explanation: 'Từ chưa khớp với câu gốc.',
      };
    }
    return null;
  }
  const issue = entry as {
    type?: unknown;
    original?: unknown;
    correction?: unknown;
    explanation?: unknown;
  };
  const validType = assessmentErrorTypes.find(item => item === issue.type);
  if (
    !validType ||
    typeof issue.original !== 'string' ||
    typeof issue.correction !== 'string' ||
    typeof issue.explanation !== 'string'
  ) {
    return null;
  }
  return {
    type: validType,
    original: issue.original,
    correction: issue.correction,
    explanation: issue.explanation,
  };
}

function mapMistake(row: SqliteRow): Mistake {
  const practiceType = parsePracticeType(row.practice_type);
  const segmentId = optionalText(row, 'segment_id');
  const sourceCurrent = flag(row, 'source_current');
  const rawMode = optionalText(row, 'speaking_mode');
  const speakingMode =
    rawMode === null ? undefined : speakingModes.find(item => item === rawMode);
  const sourceDirection =
    practiceType === 'translation'
      ? readerText(row, 'source_language') ===
        readerText(row, 'explanation_language')
        ? ('reverse' as const)
        : ('forward' as const)
      : undefined;

  return {
    id: readerText(row, 'id'),
    attemptId: readerText(row, 'attempt_id'),
    assessmentId: readerText(row, 'assessment_id'),
    errorIndex: readerInteger(row, 'error_index'),
    practiceType,
    materialId: readerText(row, 'material_id'),
    materialTitle: readerText(row, 'material_title'),
    segmentId,
    contentVersion: readerInteger(row, 'content_version'),
    type: parseIssueType(row.type),
    original: readerText(row, 'original'),
    correction: readerText(row, 'correction'),
    explanation: readerText(row, 'explanation'),
    referenceText: readerText(row, 'reference_text'),
    userAnswer: readerText(row, 'user_answer'),
    status: parseMistakeStatus(row.status),
    revision: readerInteger(row, 'revision'),
    createdAt: readerText(row, 'created_at'),
    updatedAt: readerText(row, 'updated_at'),
    sourceCurrent,
    canRetry: sourceCurrent && segmentId !== null,
    ...(sourceDirection ? { sourceDirection } : {}),
    ...(speakingMode ? { speakingMode } : {}),
  };
}

const selectMistake = `SELECT m.id, m.attempt_id, m.assessment_id, m.error_index, m.practice_type,
  m.material_id, mat.title AS material_title, m.segment_id, m.content_version,
  m.type, m.original, m.correction, m.explanation, m.reference_text, m.user_answer,
  m.status, m.revision, m.created_at, m.updated_at,
  p.source_language, p.speaking_mode, lp.explanation_language,
  (mat.deleted_at IS NULL AND mat.archived = 0 AND mat.content_version = m.content_version
   AND seg.id IS NOT NULL AND seg.deleted_at IS NULL) AS source_current
  FROM mistakes m
  JOIN materials mat ON mat.owner_id = m.owner_id AND mat.id = m.material_id
  JOIN language_profiles lp ON lp.owner_id = m.owner_id AND lp.id = m.language_profile_id
  JOIN practice_attempts p ON p.owner_id = m.owner_id AND p.id = m.attempt_id
  LEFT JOIN segments seg ON seg.owner_id = m.owner_id AND seg.material_id = m.material_id
    AND seg.content_version = m.content_version AND seg.id = m.segment_id`;

export function createSqliteMistakeRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
): MistakeRepository {
  const { ownerId, languageProfileId } = scope;

  async function transact<T>(
    action: (tx: SqliteExecutor) => Promise<MistakeResult<T>>,
  ): Promise<MistakeResult<T>> {
    try {
      let result: MistakeResult<T> | undefined;
      await database.transaction(async tx => {
        result = await action(tx);
      });
      return result ?? mistakeFailure('storage');
    } catch {
      return mistakeFailure('storage');
    }
  }

  async function readById(tx: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await tx.execute(
      `${selectMistake}
       WHERE m.owner_id = ? AND m.language_profile_id = ? AND m.id = ? AND m.deleted_at IS NULL`,
      [ownerId, languageProfileId, id],
    );
    return row ? mapMistake(row) : null;
  }

  return {
    saveFromAssessment(assessmentId, errorIndex) {
      return transact(async tx => {
        const {
          rows: [existing],
        } = await tx.execute(
          `SELECT id, language_profile_id FROM mistakes
           WHERE owner_id = ? AND assessment_id = ? AND error_index = ? AND deleted_at IS NULL`,
          [ownerId, assessmentId, errorIndex],
        );
        if (existing) {
          if (
            readerText(existing, 'language_profile_id') !== languageProfileId
          ) {
            return mistakeFailure('notFound');
          }
          const loaded = await readById(tx, readerText(existing, 'id'));
          return loaded ? success(loaded) : mistakeFailure('notFound');
        }

        const {
          rows: [source],
        } = await tx.execute(
          `SELECT a.errors, a.provider, a.model, a.prompt_version, a.pronunciation_details,
                  audio.duration_ms, p.id AS attempt_id, p.type AS practice_type, p.material_id,
                  p.segment_id, p.content_version, p.reference_text, p.user_answer
           FROM assessments a
           JOIN practice_attempts p ON p.owner_id = a.owner_id AND p.id = a.attempt_id
           JOIN practice_sessions s ON s.owner_id = p.owner_id AND s.id = p.session_id
           LEFT JOIN audio_assets audio ON audio.owner_id=p.owner_id AND audio.id=p.recording_asset_id
           WHERE a.owner_id = ? AND s.language_profile_id = ? AND a.id = ?
             AND p.status = 'submitted' AND p.deleted_at IS NULL`,
          [ownerId, languageProfileId, assessmentId],
        );
        if (!source) {
          return mistakeFailure('notFound');
        }
        const practiceType = parsePracticeType(source.practice_type);
        // Acoustic errors use a stable flattened phone ordinal within immutable
        // details; assessment/dictation keep their existing errors[] index contract.
        // Low probability alone is insufficient evidence to create a Mistake.
        const details =
          source.provider === 'pronunciada' &&
          practiceType === 'speaking' &&
          typeof source.pronunciation_details === 'string'
            ? parsePronunciationDetails(
                JSON.parse(source.pronunciation_details),
                readerText(source, 'reference_text'),
                Number(source.duration_ms),
              )
            : null;
        const extracted =
          source.provider === 'pronunciada'
            ? details &&
              source.model === details.artifactVersion &&
              source.prompt_version === details.scoringVersion
              ? pronunciationMistake(details, errorIndex)
              : null
            : extractErrorFromAssessment(
                practiceType,
                readerText(source, 'errors'),
                errorIndex,
              );
        if (!extracted) {
          return mistakeFailure('notFound');
        }
        const stamp = now().toISOString();
        const {
          rows: [inserted],
        } = await tx.execute(
          `INSERT INTO mistakes
             (owner_id, created_at, updated_at, language_profile_id, attempt_id, assessment_id, error_index,
              practice_type, material_id, segment_id, content_version, type, original, correction, explanation,
              reference_text, user_answer, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')
           RETURNING id`,
          [
            ownerId,
            stamp,
            stamp,
            languageProfileId,
            readerText(source, 'attempt_id'),
            assessmentId,
            errorIndex,
            practiceType,
            readerText(source, 'material_id'),
            optionalText(source, 'segment_id'),
            readerInteger(source, 'content_version'),
            extracted.type,
            extracted.original,
            extracted.correction,
            extracted.explanation,
            readerText(source, 'reference_text'),
            readerText(source, 'user_answer'),
          ],
        );
        const saved = inserted
          ? await readById(tx, readerText(inserted, 'id'))
          : null;
        if (!saved) {
          throw new Error('Saved mistake could not be loaded.');
        }
        return success(saved);
      });
    },
    savedForAttempt(attemptId) {
      return transact(async tx => {
        const { rows } = await tx.execute(
          `SELECT id, assessment_id, error_index FROM mistakes
           WHERE owner_id = ? AND language_profile_id = ? AND attempt_id = ? AND deleted_at IS NULL`,
          [ownerId, languageProfileId, attemptId],
        );
        return success(
          rows.map(row => ({
            mistakeId: readerText(row, 'id'),
            assessmentId: readerText(row, 'assessment_id'),
            errorIndex: readerInteger(row, 'error_index'),
          })),
        );
      });
    },
    list(filter) {
      return transact(async tx => {
        const clauses = [
          'm.owner_id = ?',
          'm.language_profile_id = ?',
          'm.deleted_at IS NULL',
          'm.status = ?',
        ];
        const params: SqliteParameter[] = [
          ownerId,
          languageProfileId,
          filter.status,
        ];
        if (filter.type) {
          clauses.push('m.type = ?');
          params.push(filter.type);
        }
        if (filter.practiceType) {
          clauses.push('m.practice_type = ?');
          params.push(filter.practiceType);
        }
        if (filter.materialId) {
          clauses.push('m.material_id = ?');
          params.push(filter.materialId);
        }
        const { rows } = await tx.execute(
          `${selectMistake}
           WHERE ${clauses.join(' AND ')}
           ORDER BY m.created_at DESC, m.id DESC`,
          params,
        );
        return success(rows.map(mapMistake));
      });
    },
    get(id) {
      return transact(async tx => {
        const mistake = await readById(tx, id);
        return mistake ? success(mistake) : mistakeFailure('notFound');
      });
    },
    setStatus(input) {
      return transact(async tx => {
        const stamp = now().toISOString();
        const {
          rows: [updated],
        } = await tx.execute(
          `UPDATE mistakes
           SET status = ?, updated_at = ?, revision = revision + 1
           WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL
           RETURNING id`,
          [
            input.status,
            stamp,
            ownerId,
            languageProfileId,
            input.id,
            input.revision,
          ],
        );
        if (!updated) {
          const existing = await readById(tx, input.id);
          return existing
            ? mistakeFailure('conflict')
            : mistakeFailure('notFound');
        }
        const reloaded = await readById(tx, input.id);
        if (!reloaded) {
          throw new Error('Updated mistake could not be loaded.');
        }
        return success(reloaded);
      });
    },
  };
}
