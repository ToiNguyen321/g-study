import starter from '../../../../../resources/learning-content/packs/starter-draft.json';
import full from '../../../../../resources/learning-content/packs/full-draft.json';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { createAssessmentSession } from '@/domain/learning/assessment-session';
import { mapBundledLearningContent } from '../map-bundled-content';
import { createPlacementRepository } from '../placement';
import { createLessonRepository } from '../lessons';
import { importCatalogDeck, readCatalogDeckCopies } from '../decks';
import { createDeckRepository } from '@/data/repositories/vocabulary/decks';
import { inspectVocabularyImport } from '@/data/repositories/vocabulary/import-vocabulary';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { Answers } from '@/domain/learning/content';
import { validLearningBackup } from '@/domain/learning/backup';

const now = () => new Date('2026-12-06T12:00:00Z');
const content = mapBundledLearningContent(starter, full);
let connection: ReturnType<typeof openTestDatabase>;
let scope: MaterialScope;
beforeEach(async () => {
  connection = openTestDatabase();
  await migrateLocalDatabase(connection.database);
  const w = await createSqliteLocalProfileRepository(
    connection.database,
    now,
  ).initialize();
  if (w.kind === 'left') throw w.error;
  scope = {
    ownerId: w.value.profile.id,
    languageProfileId: w.value.languageProfile.id,
  };
});
afterEach(() => connection.close());
const completeAnswers = () =>
  Object.fromEntries(
    content.placement.questions.map(q => [q.id, q.correctOptionId]),
  );

test('unknown/self-selection, durable answers, one submission and explicit placement acceptance', async () => {
  const r = createPlacementRepository(connection.database, scope, now);
  expect(await r.level()).toBeNull();
  await r.selectLevel('B1');
  const a = await r.start(content.placement);
  await r.save(a.id, completeAnswers());
  expect((await r.draft())?.answers).toEqual(completeAnswers());
  expect((await r.level())?.level).toBe('B1');
  const s = createAssessmentSession(() => 0);
  const result = await r.submit(a.id, s);
  expect(result.result?.recommendation).toBe('C1');
  expect(await r.submit(a.id, s)).toEqual(result);
  expect(await r.history()).toHaveLength(1);
  expect((await r.level())?.level).toBe('B1');
  await r.selectLevel('C1', a.id);
  expect(await r.level()).toMatchObject({
    level: 'C1',
    source: 'placement',
    attemptId: a.id,
  });
  expect(
    (
      await connection.database.execute(
        'SELECT count(*) AS n FROM practice_attempts',
      )
    ).rows[0].n,
  ).toBe(0);
});
test('background/leave prevents submitting and changing level, preserves invalid history and starts a new attempt', async () => {
  const r = createPlacementRepository(connection.database, scope, now);
  await r.selectLevel('A2');
  const a = await r.start(content.placement);
  await r.save(a.id, completeAnswers());
  const s = createAssessmentSession(() => 100);
  s.invalidate();
  await r.invalidate(a.id, 1200);
  await expect(r.submit(a.id, s)).rejects.toThrow();
  await expect(r.selectLevel('C1', a.id)).rejects.toThrow();
  expect((await r.level())?.level).toBe('A2');
  expect((await r.history())[0]).toMatchObject({
    result: null,
    invalidatedAt: now().toISOString(),
  });
  expect((await r.start(content.placement)).id).not.toBe(a.id);
});
test('submit race invalidates the in-memory session before a score can commit', async () => {
  const r = createPlacementRepository(connection.database, scope, now);
  const a = await r.start(content.placement);
  const s = createAssessmentSession(() => 0);
  s.invalidate();
  await expect(r.submit(a.id, s)).rejects.toThrow('assessmentInvalidated');
  expect((await r.draft())?.submittedAt).toBeNull();
});
test('materialization uses one atomic F01 graph; tap/retry/version update never duplicates or overwrites edits', async () => {
  const r = createLessonRepository(connection.database, scope, now);
  const l = content.catalog.lessons[0];
  const ids = await Promise.all([r.open(l), r.open(l)]);
  expect(ids[0]).toBe(ids[1]);
  expect(
    (await connection.database.execute('SELECT count(*) AS n FROM materials'))
      .rows[0].n,
  ).toBe(1);
  await connection.database.execute('UPDATE materials SET title=? WHERE id=?', [
    'My title',
    ids[0],
  ]);
  expect(await r.open({ ...l, version: '3' })).toBe(ids[0]);
  expect(
    (
      await connection.database.execute(
        'SELECT title FROM materials WHERE id=?',
        [ids[0]],
      )
    ).rows[0].title,
  ).toBe('My title');
  expect((await r.snapshot(ids[0])).version).toBe('2');
  const source = await r.wordSource(ids[0], 0);
  expect(source.suggestion.phonetic).toBe(l.words[0].phonetic);
  expect(source.source.text.toLowerCase()).toBe(l.words[0].term.toLowerCase());
});
test('all 30 lessons open through F01 with exact bilingual source and suggested-word source selection', async () => {
  const r = createLessonRepository(connection.database, scope, now);
  for (const l of content.catalog.lessons) {
    const id = await r.open(l);
    for (let i = 0; i < l.words.length; i++) {
      const selected = await r.wordSource(id, i);
      expect(selected.source.text.toLowerCase()).toBe(
        l.words[i].term.toLowerCase(),
      );
    }
  }
  expect(
    (await connection.database.execute('PRAGMA foreign_key_check')).rows,
  ).toEqual([]);
});
test('saving selected catalog words rolls back together and retries without creating Reader marks', async () => {
  const db = connection.database;
  const lessons = createLessonRepository(db, scope, now);
  const materialId = await lessons.open(content.catalog.lessons[0]);
  let inserts = 0;
  const interrupted = createLessonRepository(
    {
      execute: (sql, params) => db.execute(sql, params),
      transaction: work =>
        db.transaction(tx =>
          work({
            execute: async (sql, params) => {
              if (
                sql.includes('INSERT INTO vocabulary_senses') &&
                ++inserts === 2
              ) {
                throw new Error('Injected write failure');
              }
              return tx.execute(sql, params);
            },
          }),
        ),
    },
    scope,
    now,
  );
  await expect(interrupted.saveWords(materialId, [0, 1])).rejects.toBeDefined();
  expect(inserts).toBe(2);
  for (const table of [
    'vocabulary',
    'vocabulary_occurrences',
    'review_cards',
  ]) {
    expect(
      (await db.execute(`SELECT count(*) AS n FROM ${table}`)).rows,
    ).toEqual([{ n: 0 }]);
  }

  expect(await lessons.saveWords(materialId, [0, 1])).toEqual({
    added: 2,
    alreadySaved: 0,
    archived: 0,
  });
  expect(await lessons.saveWords(materialId, [0, 1])).toEqual({
    added: 0,
    alreadySaved: 2,
    archived: 0,
  });
  for (const table of ['vocabulary', 'vocabulary_senses', 'review_cards']) {
    expect(
      (await db.execute(`SELECT count(*) AS n FROM ${table}`)).rows,
    ).toEqual([{ n: 2 }]);
  }
  expect(
    (await db.execute('SELECT id FROM vocabulary_occurrences')).rows,
  ).toEqual([]);
  expect((await db.execute('SELECT id FROM annotations')).rows).toEqual([]);
});
test('archive/delete do not restore themselves; edited sources reject the original quiz', async () => {
  const r = createLessonRepository(connection.database, scope, now);
  const l = content.catalog.lessons[0];
  const id = await r.open(l);
  await connection.database.execute(
    'UPDATE materials SET archived=1 WHERE id=?',
    [id],
  );
  await expect(r.open(l)).rejects.toThrow('unavailable');
  await connection.database.execute(
    'UPDATE materials SET archived=0,source_text=?,content_version=2 WHERE id=?',
    ['Edited source.', id],
  );
  await expect(
    r.submitQuiz(
      id,
      'quiz-source-edit-1',
      {},
      createAssessmentSession(() => 0),
    ),
  ).rejects.toThrow('sourceChanged');
  expect((await r.progress())[0].completed).toBe(false);
});
test('quiz is objective/idempotent and invalidated submit cannot count completion', async () => {
  const r = createLessonRepository(connection.database, scope, now);
  const l = content.catalog.lessons[0];
  const id = await r.open(l);
  const answers: Answers = Object.fromEntries(
    l.quiz.map(q => [q.id, q.correctOptionId]),
  );
  const s = createAssessmentSession(() => 50);
  expect(await r.submitQuiz(id, 'quiz-transaction-1', answers, s)).toBe(3);
  expect(await r.submitQuiz(id, 'quiz-transaction-1', answers, s)).toBe(3);
  expect((await r.progress())[0].completed).toBe(true);
  await r.invalidateQuiz(id, 'quiz-transaction-1');
  expect(await r.quizHistory(id)).toHaveLength(0);
  expect((await r.progress())[0].completed).toBe(false);
  expect(
    (await connection.database.execute('SELECT count(*) AS n FROM assessments'))
      .rows[0].n,
  ).toBe(0);
});
test('catalog Deck imports use T17, preserve IPA/examples/SRS and do not duplicate across retry/metadata updates', async () => {
  const d = content.catalog.decks[0];
  const matches = await inspectVocabularyImport(
    connection.database,
    scope,
    'vi',
    d.entries,
  );
  const first = await importCatalogDeck(
    connection.database,
    scope,
    'vi',
    d.entries,
    now,
    d.id,
    d.title,
    'catalog-deck-first',
    false,
    { matches, allowNewMeanings: false, allowMissingMeanings: false },
  );
  if (first.kind === 'left') throw first.error;
  const updated = d.entries.map(e => ({
    ...e,
    phonetic: '/edited-by-next-pack/',
  }));
  const matches2 = await inspectVocabularyImport(
    connection.database,
    scope,
    'vi',
    updated,
  );
  const second = await importCatalogDeck(
    connection.database,
    scope,
    'vi',
    updated,
    now,
    d.id,
    'New catalog title',
    'catalog-deck-next-version',
    false,
    { matches: matches2, allowNewMeanings: false, allowMissingMeanings: false },
  );
  if (second.kind === 'left') throw second.error;
  expect(second.value.deckId).toBe(first.value.deckId);
  expect(
    (
      await connection.database.execute(
        'SELECT count(*) AS n FROM vocabulary_decks',
      )
    ).rows[0].n,
  ).toBe(1);
  expect(
    (
      await connection.database.execute(
        'SELECT count(*) AS n FROM review_cards',
      )
    ).rows[0].n,
  ).toBe(20);
  expect(
    (
      await connection.database.execute(
        'SELECT phonetic FROM vocabulary WHERE surface_form=?',
        [d.entries[0].term],
      )
    ).rows[0].phonetic,
  ).toBe(d.entries[0].phonetic);
  expect(
    (
      await connection.database.execute(
        'SELECT count(*) AS n FROM vocabulary_occurrences',
      )
    ).rows[0].n,
  ).toBe(0);
});
test('backup round-trip retains T21 snapshots, levels, links, IPA and valid scores without bundling the catalog', async () => {
  const p = createPlacementRepository(connection.database, scope, now);
  const a = await p.start(content.placement);
  await p.save(a.id, completeAnswers());
  await p.submit(
    a.id,
    createAssessmentSession(() => 0),
  );
  await p.selectLevel('C1', a.id);
  const lessons = createLessonRepository(connection.database, scope, now);
  const id = await lessons.open(content.catalog.lessons[0]);
  await lessons.submitQuiz(
    id,
    'quiz-backup-roundtrip',
    {},
    createAssessmentSession(() => 0),
  );
  const backup = createSqliteBackupRepository(connection.database);
  const snapshot = await backup.readSnapshot();
  if (snapshot.kind === 'left') throw snapshot.error;
  expect(snapshot.value).not.toHaveProperty('catalog');
  expect(
    validLearningBackup(
      snapshot.value as unknown as Record<string, Record<string, unknown>[]>,
    ),
  ).toBe(true);
  const restored = await backup.restoreSnapshot(snapshot.value);
  expect(restored.kind).toBe('right');
  expect((await p.level())?.level).toBe('C1');
  expect(await p.history()).toHaveLength(1);
  expect(await lessons.quizHistory(id)).toHaveLength(1);
  expect(
    (await connection.database.execute('PRAGMA foreign_key_check')).rows,
  ).toEqual([]);
});
test('old backup missing T21 fields clears T21 state without losing personal materials', async () => {
  const r = createLessonRepository(connection.database, scope, now);
  await r.open(content.catalog.lessons[0]);
  const backup = createSqliteBackupRepository(connection.database);
  const snapshot = await backup.readSnapshot();
  if (snapshot.kind === 'left') throw snapshot.error;
  const old = {
    ...snapshot.value,
    learningLevels: undefined,
    placementAttempts: undefined,
    catalogMaterialLinks: undefined,
    catalogQuizAttempts: undefined,
    catalogDeckLinks: undefined,
  };
  expect((await backup.restoreSnapshot(old)).kind).toBe('right');
  expect(await r.progress()).toEqual([]);
  expect(
    (await connection.database.execute('SELECT count(*) AS n FROM materials'))
      .rows[0].n,
  ).toBe(1);
});

test('reading a catalog copy keeps personal rename, removed entries and shared review scheduling untouched', async () => {
  const definition = content.catalog.decks[0];
  const matches = await inspectVocabularyImport(
    connection.database,
    scope,
    'vi',
    definition.entries,
  );
  const imported = await importCatalogDeck(
    connection.database,
    scope,
    'vi',
    definition.entries,
    now,
    definition.id,
    definition.title,
    'personal-copy',
    false,
    { matches, allowNewMeanings: false, allowMissingMeanings: false },
  );
  if (imported.kind === 'left' || !imported.value.deckId)
    throw new Error('Fixture import failed');
  const repository = createDeckRepository(connection.database, scope, now);
  const listed = await repository.list(false);
  if (listed.kind === 'left') throw listed.error;
  const deck = listed.value.find(item => item.id === imported.value.deckId)!;
  expect(
    (await repository.rename(deck.id, deck.revision, 'My revised deck')).kind,
  ).toBe('right');
  const items = await repository.items(deck.id);
  if (items.kind === 'left') throw items.error;
  const first = items.value[0];
  expect(first.vocabularyId).toEqual(expect.any(String));
  expect((await repository.removeItem(deck.id, first.id)).kind).toBe('right');
  const cardsBefore = (
    await connection.database.execute(
      'SELECT id,due_at FROM review_cards ORDER BY id',
    )
  ).rows;
  const copies = await readCatalogDeckCopies(connection.database, scope);
  expect(copies).toEqual([
    {
      catalogDeckId: definition.id,
      deckId: deck.id,
      name: 'My revised deck',
      unavailable: false,
    },
  ]);
  const remaining = await repository.items(deck.id);
  if (remaining.kind === 'left') throw remaining.error;
  expect(remaining.value.some(item => item.id === first.id)).toBe(false);
  expect(
    (
      await connection.database.execute(
        'SELECT id,due_at FROM review_cards ORDER BY id',
      )
    ).rows,
  ).toEqual(cardsBefore);
  const renamed = await repository.list(false);
  if (renamed.kind === 'left') throw renamed.error;
  expect(
    (await repository.setArchived(deck.id, renamed.value[0].revision, true))
      .kind,
  ).toBe('right');
  expect(
    (await readCatalogDeckCopies(connection.database, scope))[0].unavailable,
  ).toBe(true);
});
