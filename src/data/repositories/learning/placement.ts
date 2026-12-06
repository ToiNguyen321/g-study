import type { AssessmentSession } from '@/domain/learning/assessment-session';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { isLearningLevel } from '@/domain/learning/content';
import type {
  Answers,
  LearningLevel,
  LevelPreference,
  PlacementAttempt,
  PlacementDefinition,
} from '@/domain/learning/content';
import { scorePlacement, validateAnswers } from '@/domain/learning/placement';
import { validatePlacement } from '@/domain/learning/validator';

/** Mutations require the captured profile to still be active, including after restore. */
export async function assertLearningScope(
  tx: SqliteExecutor,
  scope: MaterialScope,
) {
  const { rows } = await tx.execute(
    `SELECT p.id FROM language_profiles p JOIN app_settings s ON s.owner_id=p.owner_id AND s.active_language_profile_id=p.id WHERE p.owner_id=? AND p.id=? AND p.deleted_at IS NULL AND s.deleted_at IS NULL AND p.target_language='en' AND p.explanation_language='vi'`,
    [scope.ownerId, scope.languageProfileId],
  );
  if (!rows.length) throw new Error('inactiveProfile');
}
function decodeAttempt(row: Record<string, unknown>): PlacementAttempt {
  if (
    typeof row.id !== 'string' ||
    typeof row.definition !== 'string' ||
    typeof row.answers !== 'string' ||
    typeof row.started_at !== 'string'
  )
    throw new Error('invalidAttempt');
  const definition: unknown = JSON.parse(row.definition);
  validatePlacement(definition, false);
  const answers: Answers = JSON.parse(row.answers);
  validateAnswers(definition.questions, answers);
  const submittedAt =
    typeof row.submitted_at === 'string' ? row.submitted_at : null;
  const invalidatedAt =
    typeof row.invalidated_at === 'string' ? row.invalidated_at : null;
  return {
    id: row.id,
    definition,
    answers,
    startedAt: row.started_at,
    submittedAt,
    invalidatedAt,
    elapsedMs: typeof row.elapsed_ms === 'number' ? row.elapsed_ms : null,
    result:
      submittedAt && !invalidatedAt
        ? scorePlacement(definition, answers)
        : null,
  };
}
/** Owns durable placement drafts and immutable submitted attempts. No learning metrics are emitted. */
export function createPlacementRepository(
  db: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  allowDraft = false,
) {
  const params = [scope.ownerId, scope.languageProfileId];
  async function find(tx: SqliteExecutor, id: string) {
    const { rows } = await tx.execute(
      'SELECT * FROM placement_attempts WHERE owner_id=? AND language_profile_id=? AND id=?',
      [...params, id],
    );
    if (!rows[0]) throw new Error('notFound');
    return decodeAttempt(rows[0]);
  }
  return {
    async level(): Promise<LevelPreference | null> {
      const { rows } = await db.execute(
        'SELECT * FROM learning_levels WHERE owner_id=? AND language_profile_id=?',
        params,
      );
      const r = rows[0];
      if (!r) return null;
      if (
        !isLearningLevel(r.level) ||
        (r.source !== 'self' && r.source !== 'placement') ||
        typeof r.updated_at !== 'string'
      )
        throw new Error('invalidLevel');
      return {
        level: r.level,
        source: r.source,
        attemptId: typeof r.attempt_id === 'string' ? r.attempt_id : null,
        updatedAt: r.updated_at,
      };
    },
    async selectLevel(level: LearningLevel, attemptId: string | null = null) {
      if (!isLearningLevel(level)) throw new Error('invalidLevel');
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        if (attemptId) {
          const attempt = await find(tx, attemptId);
          if (
            attempt.invalidatedAt ||
            !attempt.submittedAt ||
            attempt.result?.recommendation !== level
          )
            throw new Error('invalidPlacementConfirmation');
        }
        await tx.execute(
          `INSERT INTO learning_levels(owner_id,language_profile_id,level,source,attempt_id,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id,language_profile_id) DO UPDATE SET level=excluded.level,source=excluded.source,attempt_id=excluded.attempt_id,updated_at=excluded.updated_at`,
          [
            ...params,
            level,
            attemptId ? 'placement' : 'self',
            attemptId,
            now().toISOString(),
          ],
        );
      });
    },
    async draft(): Promise<PlacementAttempt | null> {
      const { rows } = await db.execute(
        'SELECT * FROM placement_attempts WHERE owner_id=? AND language_profile_id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
        params,
      );
      return rows[0] ? decodeAttempt(rows[0]) : null;
    },
    async history(): Promise<PlacementAttempt[]> {
      const { rows } = await db.execute(
        'SELECT * FROM placement_attempts WHERE owner_id=? AND language_profile_id=? AND (submitted_at IS NOT NULL OR invalidated_at IS NOT NULL) ORDER BY started_at DESC, id DESC LIMIT 20',
        params,
      );
      return rows.map(decodeAttempt);
    },
    async start(definition: PlacementDefinition): Promise<PlacementAttempt> {
      validatePlacement(definition, !allowDraft);
      let result: PlacementAttempt | undefined;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        const { rows } = await tx.execute(
          'SELECT * FROM placement_attempts WHERE owner_id=? AND language_profile_id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
          params,
        );
        if (rows[0])
          await tx.execute(
            'UPDATE placement_attempts SET invalidated_at=? WHERE owner_id=? AND language_profile_id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
            [now().toISOString(), ...params],
          );
        const created = await tx.execute(
          `INSERT INTO placement_attempts(owner_id,language_profile_id,definition,answers,started_at) VALUES(?,?,?,'{}',?) RETURNING *`,
          [...params, JSON.stringify(definition), now().toISOString()],
        );
        result = decodeAttempt(created.rows[0]);
      });
      if (!result) throw new Error('storage');
      return result;
    },
    async save(id: string, answers: Answers): Promise<PlacementAttempt> {
      let result: PlacementAttempt | undefined;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        const attempt = await find(tx, id);
        if (attempt.submittedAt || attempt.invalidatedAt)
          throw new Error('assessmentInvalidated');
        validateAnswers(attempt.definition.questions, answers);
        await tx.execute(
          'UPDATE placement_attempts SET answers=? WHERE owner_id=? AND language_profile_id=? AND id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
          [JSON.stringify(answers), ...params, id],
        );
        result = { ...attempt, answers };
      });
      if (!result) throw new Error('storage');
      return result;
    },
    async submit(
      id: string,
      session: AssessmentSession,
    ): Promise<PlacementAttempt> {
      let result: PlacementAttempt | undefined;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        const attempt = await find(tx, id);
        if (attempt.invalidatedAt) throw new Error('assessmentInvalidated');
        if (attempt.submittedAt) {
          result = attempt;
          return;
        }
        session.assertActive();
        const submittedAt = now().toISOString();
        const score = scorePlacement(attempt.definition, attempt.answers);
        await tx.execute(
          'UPDATE placement_attempts SET submitted_at=?,result=?,elapsed_ms=? WHERE owner_id=? AND language_profile_id=? AND id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
          [
            submittedAt,
            JSON.stringify(score),
            session.elapsedMs(),
            ...params,
            id,
          ],
        );
        session.assertActive();
        result = {
          ...attempt,
          submittedAt,
          elapsedMs: session.elapsedMs(),
          result: score,
        };
      });
      if (!result) throw new Error('storage');
      return result;
    },
    async invalidate(id: string, elapsedMs: number) {
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        await tx.execute(
          'UPDATE placement_attempts SET invalidated_at=COALESCE(invalidated_at,?), elapsed_ms=COALESCE(elapsed_ms,?) WHERE owner_id=? AND language_profile_id=? AND id=?',
          [
            now().toISOString(),
            Math.max(0, Math.floor(elapsedMs)),
            ...params,
            id,
          ],
        );
      });
    },
    async abandon(id: string) {
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        await tx.execute(
          'DELETE FROM placement_attempts WHERE owner_id=? AND language_profile_id=? AND id=? AND submitted_at IS NULL AND invalidated_at IS NULL',
          [...params, id],
        );
      });
    },
  };
}
