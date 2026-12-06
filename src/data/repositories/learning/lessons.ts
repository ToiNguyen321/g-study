import type { AssessmentSession } from '@/domain/learning/assessment-session';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  Answers,
  LessonDefinition,
  LessonProgress,
} from '@/domain/learning/content';
import { scoreQuestions } from '@/domain/learning/placement';
import { validateCatalog } from '@/domain/learning/validator';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';
import { assertLearningScope } from './placement';

function decodeLesson(value: unknown): LessonDefinition {
  if (typeof value !== 'string') throw new Error('invalidSnapshot');
  const lesson: unknown = JSON.parse(value);
  const catalog: unknown = {
    schemaVersion: 1,
    catalogVersion: 'snapshot',
    lessons: [lesson],
    decks: [],
  };
  validateCatalog(catalog, false);
  return catalog.lessons[0];
}
/** Materializes through F01 in the same transaction as its durable catalog link. Never overwrites user edits. */
export function createLessonRepository(
  db: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  allowDraft = false,
) {
  const params = [scope.ownerId, scope.languageProfileId];
  async function linked(tx: SqliteExecutor, materialId: string) {
    const { rows } = await tx.execute(
      `SELECT l.*,m.source_text,m.content_version,m.archived,m.deleted_at FROM catalog_material_links l JOIN materials m ON m.owner_id=l.owner_id AND m.language_profile_id=l.language_profile_id AND m.id=l.material_id WHERE l.owner_id=? AND l.language_profile_id=? AND l.material_id=?`,
      [...params, materialId],
    );
    const r = rows[0];
    if (!r || r.archived !== 0 || r.deleted_at !== null)
      throw new Error('unavailable');
    const lesson = decodeLesson(r.snapshot);
    if (r.source_text !== lesson.sourceText || r.content_version !== 1)
      throw new Error('sourceChanged');
    return lesson;
  }
  return {
    async progress(): Promise<LessonProgress[]> {
      const { rows } = await db.execute(
        `SELECT l.lesson_id,l.version,l.material_id,l.completed_at,l.snapshot,m.source_text,m.content_version,m.archived,m.deleted_at FROM catalog_material_links l JOIN materials m ON m.owner_id=l.owner_id AND m.language_profile_id=l.language_profile_id AND m.id=l.material_id WHERE l.owner_id=? AND l.language_profile_id=?`,
        params,
      );
      return rows.map(r => {
        if (
          typeof r.lesson_id !== 'string' ||
          typeof r.version !== 'string' ||
          typeof r.material_id !== 'string'
        )
          throw new Error('invalidLink');
        return {
          lessonId: r.lesson_id,
          version: r.version,
          materialId: r.material_id,
          completed: r.completed_at !== null,
          unavailable: r.archived !== 0 || r.deleted_at !== null,
          sourceChanged:
            r.source_text !== decodeLesson(r.snapshot).sourceText ||
            r.content_version !== 1,
        };
      });
    },
    async open(lesson: LessonDefinition): Promise<string> {
      validateCatalog(
        {
          schemaVersion: 1,
          catalogVersion: 'materialize',
          lessons: [lesson],
          decks: [],
        },
        !allowDraft,
      );
      let materialId: string | undefined;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        // Reuse the user's first version even when a newer catalog definition is installed.
        const { rows } = await tx.execute(
          `SELECT l.material_id,m.archived,m.deleted_at FROM catalog_material_links l JOIN materials m ON m.owner_id=l.owner_id AND m.language_profile_id=l.language_profile_id AND m.id=l.material_id WHERE l.owner_id=? AND l.language_profile_id=? AND l.lesson_id=? ORDER BY l.version LIMIT 1`,
          [...params, lesson.id],
        );
        if (rows[0]) {
          if (
            rows[0].archived !== 0 ||
            rows[0].deleted_at !== null ||
            typeof rows[0].material_id !== 'string'
          )
            throw new Error('unavailable');
          materialId = rows[0].material_id;
          return;
        }
        const adapter: SqliteDatabase = {
          execute: (sql, p) => tx.execute(sql, p),
          transaction: work => work(tx),
        };
        const result = await createLibrary(
          createSqliteMaterialRepository(adapter, scope, now),
          englishLanguageProcessor,
        ).save(
          {
            title: lesson.title,
            sourceText: lesson.sourceText,
            tags: [lesson.level, lesson.topic],
          },
          null,
        );
        if (result.kind === 'left') throw new Error('materialSaveFailed');
        materialId = result.value.id;
        await tx.execute(
          'INSERT INTO catalog_material_links(owner_id,language_profile_id,lesson_id,version,material_id,snapshot) VALUES(?,?,?,?,?,?)',
          [
            ...params,
            lesson.id,
            lesson.version,
            materialId,
            JSON.stringify(lesson),
          ],
        );
        // Translation snapshots remain catalog-owned. F02 has only manual/AI origins;
        // do not mislabel editorial text or overwrite a learner's own translation.
      });
      if (!materialId) throw new Error('storage');
      return materialId;
    },
    async wordSource(materialId: string, wordIndex: number) {
      const lesson = await linked(db, materialId);
      const word = lesson.words[wordIndex];
      if (!word) throw new Error('notFound');
      const translation = lesson.translations.find(
        t => t.id === word.sourceSegmentId,
      );
      if (!translation) throw new Error('notFound');
      const offset = translation.source
        .toLocaleLowerCase('en')
        .indexOf(word.term.toLocaleLowerCase('en'));
      if (offset < 0) throw new Error('notFound');
      const start = translation.start + offset;
      const end = start + word.term.length;
      const { rows } = await db.execute(
        'SELECT id,text,start_offset FROM segments WHERE owner_id=? AND material_id=? AND content_version=1 AND deleted_at IS NULL AND start_offset<=? AND end_offset>=?',
        [scope.ownerId, materialId, start, end],
      );
      const row = rows[0];
      if (
        !row ||
        typeof row.id !== 'string' ||
        typeof row.text !== 'string' ||
        typeof row.start_offset !== 'number'
      )
        throw new Error('notFound');
      return {
        source: {
          materialId,
          contentVersion: 1,
          segmentId: row.id,
          start: start - row.start_offset,
          end: end - row.start_offset,
          text: lesson.sourceText.slice(start, end),
        },
        context: row.text,
        suggestion: word,
      };
    },
    snapshot: (materialId: string) => linked(db, materialId),
    async forReader(materialId: string): Promise<LessonDefinition | null> {
      try {
        return await linked(db, materialId);
      } catch (error) {
        if (
          error instanceof Error &&
          ['unavailable', 'sourceChanged'].includes(error.message)
        )
          return null;
        throw error;
      }
    },
    async quizHistory(materialId: string) {
      const { rows } = await db.execute(
        'SELECT id,score,submitted_at FROM catalog_quiz_attempts WHERE owner_id=? AND language_profile_id=? AND material_id=? AND invalidated_at IS NULL ORDER BY submitted_at DESC LIMIT 20',
        [...params, materialId],
      );
      return rows;
    },
    async submitQuiz(
      materialId: string,
      actionId: string,
      answers: Answers,
      session: AssessmentSession,
    ) {
      if (!/^[a-zA-Z0-9-]{10,100}$/.test(actionId))
        throw new Error('invalidAction');
      let score = 0;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        const { rows } = await tx.execute(
          'SELECT score,material_id,invalidated_at FROM catalog_quiz_attempts WHERE owner_id=? AND language_profile_id=? AND id=?',
          [...params, actionId],
        );
        if (rows[0]) {
          if (
            rows[0].invalidated_at !== null ||
            rows[0].material_id !== materialId ||
            typeof rows[0].score !== 'number'
          )
            throw new Error('conflict');
          score = rows[0].score;
          return;
        }
        session.assertActive();
        const lesson = await linked(tx, materialId);
        score = scoreQuestions(lesson.quiz, answers);
        const at = now().toISOString();
        await tx.execute(
          'INSERT INTO catalog_quiz_attempts(id,owner_id,language_profile_id,lesson_id,version,material_id,snapshot,answers,score,submitted_at,elapsed_ms) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
          [
            actionId,
            ...params,
            lesson.id,
            lesson.version,
            materialId,
            JSON.stringify(lesson.quiz),
            JSON.stringify(answers),
            score,
            at,
            session.elapsedMs(),
          ],
        );
        await tx.execute(
          'UPDATE catalog_material_links SET completed_at=COALESCE(completed_at,?) WHERE owner_id=? AND language_profile_id=? AND material_id=?',
          [at, ...params, materialId],
        );
        session.assertActive();
      });
      session.assertActive();
      return score;
    },
    async invalidateQuiz(materialId: string, actionId: string) {
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        await tx.execute(
          'UPDATE catalog_quiz_attempts SET invalidated_at=COALESCE(invalidated_at,?) WHERE owner_id=? AND language_profile_id=? AND material_id=? AND id=?',
          [now().toISOString(), ...params, materialId, actionId],
        );
        await tx.execute(
          'UPDATE catalog_material_links SET completed_at=(SELECT MIN(submitted_at) FROM catalog_quiz_attempts WHERE owner_id=? AND language_profile_id=? AND material_id=? AND invalidated_at IS NULL) WHERE owner_id=? AND language_profile_id=? AND material_id=?',
          [...params, materialId, ...params, materialId],
        );
      });
    },
  };
}
