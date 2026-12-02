/// <reference types="node" />

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { localProfileMigration } from '@/data/datasources/local/sqlite/migrations/001-local-profile';
import { libraryMigration } from '@/data/datasources/local/sqlite/migrations/002-library';
import { themeModeMigration } from '@/data/datasources/local/sqlite/migrations/003-theme-mode';
import { readerMigration } from '@/data/datasources/local/sqlite/migrations/004-reader';
import { vocabularyMigration } from '@/data/datasources/local/sqlite/migrations/005-vocabulary';
import { aiCacheMigration } from '@/data/datasources/local/sqlite/migrations/006-ai-cache';
import { translationMigration } from '@/data/datasources/local/sqlite/migrations/007-translation';
import { readingLineSpacingMigration } from '@/data/datasources/local/sqlite/migrations/008-reading-line-spacing';
import { referenceAudioMigration } from '@/data/datasources/local/sqlite/migrations/009-reference-audio';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { createLocalApp } from '@/di/local-app';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { scoreDictation } from '@/domain/use-cases/dictation/score';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createTranslation } from '@/domain/use-cases/translation/translation';

import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-02T09:15:00Z');
const source = {
  title: 'Chép chính tả',
  sourceText: 'Good morning. Try again.',
  tags: [],
};

function value<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

type Database = ReturnType<typeof openTestDatabase>['database'];

async function start(database: Database) {
  const app = createLocalApp(async () => database, now);
  const { profile, languageProfile } = value(await app.initialize());
  const scope = { ownerId: profile.id, languageProfileId: languageProfile.id };
  return {
    app,
    scope,
    library: app.library(scope),
    reader: app.reader(scope),
    dictation: app.dictation(scope, languageProfile.targetLanguage),
  };
}

test('chuẩn hóa Unicode, khoảng trắng, hoa thường, dấu câu và giữ apostrophe trong từ', () => {
  expect(
    value(
      scoreDictation('“I can’t drink Café.”', " i CAN'T  drink Cafe\u0301! "),
    ),
  ).toMatchObject({
    score: 100,
    distance: 0,
    edits: [],
  });
  expect(value(scoreDictation("can't", 'cant')).edits).toEqual([
    { kind: 'replacement', expected: "can't", actual: 'cant' },
  ]);
  expect(scoreDictation('💬!', 'anything')).toMatchObject({
    error: { code: 'emptyReference' },
  });
  expect(scoreDictation('Try.', 'more '.repeat(513))).toMatchObject({
    error: { code: 'tooLong' },
  });
});

test('so khớp xác định từ thiếu, thừa, thay và chấm câu trả lời rỗng', () => {
  expect(value(scoreDictation('one two three', 'one three'))).toEqual({
    score: 67,
    distance: 1,
    referenceTokens: 3,
    edits: [{ kind: 'missing', expected: 'two' }],
  });
  expect(value(scoreDictation('one two', 'one extra extra two')).edits).toEqual(
    [
      { kind: 'extra', actual: 'extra' },
      { kind: 'extra', actual: 'extra' },
    ],
  );
  expect(value(scoreDictation('one two', 'one too')).edits).toEqual([
    { kind: 'replacement', expected: 'two', actual: 'too' },
  ]);
  expect(value(scoreDictation('one two', '  '))).toMatchObject({
    score: 0,
    distance: 2,
  });
  expect(value(scoreDictation('one', 'red yellow green')).score).toBe(0);
});

test('bài và điểm local lưu nguyên tử, chống nộp lặp và giữ snapshot khi sửa nguồn', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gstudy-dictation-'));
  const path = join(dir, 'app.sqlite');
  let connection = openTestDatabase(path);
  try {
    const first = await start(connection.database);
    const material = value(await first.library.save(source, null));
    const document = value(await first.reader.read(material.id));
    const location = {
      materialId: material.id,
      contentVersion: 1,
      segmentId: document.segments[0].id,
    };
    const attempt = value(await first.dictation.open(location));
    const revealed = value(await first.dictation.reveal(attempt));
    const draft = value(await first.dictation.saveDraft(revealed, 'Good'));
    expect(draft.transcriptRevealed).toBe(true);
    await connection.database
      .execute(`CREATE TRIGGER fail_dictation BEFORE INSERT ON assessments
      BEGIN SELECT RAISE(ABORT, 'fixture'); END`);
    expect(await first.dictation.submit(draft, 'Good')).toMatchObject({
      error: { code: 'storage' },
    });
    expect(value(await first.dictation.open(location))).toEqual(draft);
    await connection.database.execute('DROP TRIGGER fail_dictation');
    const [one, two] = await Promise.all([
      first.dictation.submit(draft, 'Good'),
      first.dictation.submit(draft, 'Good'),
    ]);
    expect(value(one)).toEqual(value(two));
    expect(
      await first.dictation.submit(draft, 'Different answer'),
    ).toMatchObject({ error: { code: 'conflict' } });
    expect(
      (
        await connection.database.execute(
          'SELECT provider, prompt_version FROM assessments',
        )
      ).rows,
    ).toEqual([{ provider: 'local', prompt_version: 'dictation-1' }]);
    expect(value(await first.dictation.practiceKind(draft.id))).toBe(
      'dictation',
    );
    const newerDraft = value(await first.dictation.open(location, true));
    expect(newerDraft).toMatchObject({
      status: 'draft',
      transcriptRevealed: false,
      userAnswer: '',
    });

    connection.close();
    connection = openTestDatabase(path);
    const second = await start(connection.database);
    expect(value(await second.dictation.open(location))).toEqual(newerDraft);
    value(
      await second.library.save(
        { ...source, sourceText: 'New content.' },
        material,
        true,
      ),
    );
    expect(await second.dictation.submit(newerDraft, '')).toMatchObject({
      error: { code: 'stale' },
    });
    expect(value(await second.dictation.readResult(draft.id))).toMatchObject({
      attempt: {
        referenceText: 'Good morning.',
        userAnswer: 'Good',
        status: 'submitted',
        transcriptRevealed: true,
      },
      assessment: {
        score: 50,
        edits: [{ kind: 'missing', expected: 'morning' }],
      },
    });
    expect(
      value(await second.dictation.history(material.id)).items.map(
        item => item.id,
      ),
    ).toEqual([draft.id]);
    const other = second.app.dictation(
      { ...second.scope, languageProfileId: 'other-profile' },
      'en',
    );
    expect(await other.readResult(draft.id)).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('migration 10 giữ bài dịch và đánh giá đang có, rollback khi schema cũ xung đột', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.execute('PRAGMA foreign_keys = ON');
    await database.transaction(async tx => {
      for (const statement of [
        ...localProfileMigration,
        ...libraryMigration,
        ...themeModeMigration,
        ...readerMigration,
        ...vocabularyMigration,
        ...aiCacheMigration,
        ...translationMigration,
        ...readingLineSpacingMigration,
        ...referenceAudioMigration,
      ])
        await tx.execute(statement);
      await tx.execute('PRAGMA user_version = 9');
    });
    const workspace = value(
      await createSqliteLocalProfileRepository(database, now).initialize(),
    );
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = createLibrary(
      createSqliteMaterialRepository(database, scope, now),
      englishLanguageProcessor,
    );
    const material = value(await library.save(source, null));
    const {
      rows: [segment],
    } = await database.execute(
      'SELECT id FROM segments WHERE material_id = ? AND order_index = 0',
      [material.id],
    );
    if (typeof segment?.id !== 'string')
      throw new Error('Missing legacy segment.');
    const translation = createTranslation(
      createSqliteTranslationRepository(database, scope, now),
      { sourceLanguage: 'en', targetLanguage: 'vi' },
      async () => null,
    );
    const draft = value(
      await translation.open(
        { materialId: material.id, contentVersion: 1, segmentId: segment.id },
        'forward',
      ),
    );
    value(await translation.writeAttempt(draft, 'Chào buổi sáng.', true));
    await database.execute(
      `INSERT INTO assessments (owner_id, attempt_id, created_at, provider, model, prompt_version, schema_version, summary, score,
          metrics, errors, suggestions) VALUES (?, ?, ?, 'fixture', 'test', '1', 1, 'Giữ nguyên', 92, '{}', '[]', '[]')`,
      [scope.ownerId, draft.id, now().toISOString()],
    );
    const prior = value(await translation.readResult(draft.id));

    await database.execute(
      'CREATE TABLE sessions_before_dictation (legacy TEXT)',
    );
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 9 },
    ]);
    expect(value(await translation.readResult(draft.id))).toEqual(prior);
    await database.execute('DROP TABLE sessions_before_dictation');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 14 },
    ]);
    expect(value(await translation.readResult(draft.id))).toEqual(prior);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
    const after = await start(database);
    expect(value(await after.dictation.practiceKind(draft.id))).toBe(
      'translation',
    );
    expect(
      value(
        await after.dictation.open({
          materialId: material.id,
          contentVersion: 1,
          segmentId: segment.id,
        }),
      ).status,
    ).toBe('draft');
  } finally {
    close();
  }
});
