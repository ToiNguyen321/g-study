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
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createLocalApp } from '@/di/local-app';
import { aiFailure } from '@/domain/entities/ai/ai';
import type { AiResult } from '@/domain/entities/ai/ai';

import { createFakeAiProvider } from '../test-utils/fake-ai-provider';
import { openTestDatabase } from '../test-utils/open-test-database';
import { seedLegacyWorkspace } from '../test-utils/seed-legacy-workspace';

type Database = ReturnType<typeof openTestDatabase>['database'];
const pair = { sourceLanguage: 'en', targetLanguage: 'vi' };
const source = {
  title: 'Thời tiết',
  sourceText: 'It was raining. It cleared up later.',
  tags: [],
};
const now = () => new Date('2026-12-02T09:00:00.000Z');

function unwrap<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

const metadata = {
  provider: 'fixture',
  model: 'fixture',
  schemaVersion: 1,
  promptVersion: '1',
};
const payload = {
  summary: 'Fixture feedback',
  score: null,
  metrics: {},
  errors: [
    {
      type: 'grammar',
      severity: 'low',
      original: 'it were',
      correction: 'it was',
      explanation: 'Agreement',
    },
  ],
  suggestions: ['Try past tense.'],
};
const consent = () => ({
  signal: new AbortController().signal,
  discloseExternalProcessing: true,
});

async function start(
  database: Database,
  handler: () => AiResult<unknown> = () => aiFailure('offline'),
) {
  const app = createLocalApp(async () => database, now);
  const workspace = unwrap(await app.initialize());
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  const fake = createFakeAiProvider(async () => handler());
  const ai = app.ai(scope.ownerId, {
    provider: fake.provider,
    config: { id: 'fixture', models: { assessTranslation: metadata } },
    getAccess: () => ({ aiEnabled: true, providerConfigId: 'fixture' }),
    digest: async () => 'a'.repeat(64),
    limits: {
      maxStringLength: 400,
      maxItems: 10,
      maxRequestBytes: 4000,
      maxResponseBytes: 4000,
      maxAudioBytes: 1,
      timeoutMs: 1000,
    },
  });
  return {
    app,
    library: app.library(scope),
    reader: app.reader(scope),
    scope,
    fake,
    translation: app.translation(scope, pair, async () => ai),
  };
}

test('dịch hai chiều lấy đúng snapshot, lưu nháp và nộp idempotent qua mở lại', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-translation-'));
  const path = join(directory, 'app.sqlite');
  let connection = openTestDatabase(path);
  try {
    let response: AiResult<unknown> = aiFailure('offline');
    const first = await start(connection.database, () => response);
    const material = unwrap(await first.library.save(source, null));
    const reader = unwrap(await first.reader.read(material.id));
    const location = {
      materialId: material.id,
      segmentId: reader.segments[0].id,
      contentVersion: 1,
    };

    const forward = unwrap(await first.translation.open(location, 'forward'));
    expect(forward).toMatchObject({
      referenceText: 'It was raining.',
      ...pair,
      status: 'draft',
    });
    expect(await first.translation.open(location, 'reverse')).toMatchObject({
      error: { code: 'missingTranslation' },
    });
    const savedTranslation = unwrap(
      await first.translation.save({
        ...location,
        original: null,
        origin: 'manual',
        text: 'Trời đang mưa.',
      }),
    );
    expect(
      await first.translation.save({
        ...location,
        original: null,
        origin: 'manual',
        text: 'Race',
      }),
    ).toMatchObject({ error: { code: 'conflict' } });
    const reverse = unwrap(await first.translation.open(location, 'reverse'));
    expect(reverse).toMatchObject({
      referenceText: 'Trời đang mưa.',
      sourceLanguage: 'vi',
      targetLanguage: 'en',
    });
    unwrap(
      await first.translation.save({
        ...location,
        original: savedTranslation,
        origin: 'manual',
        text: 'Lúc đó trời mưa.',
      }),
    );
    const draft = unwrap(
      await first.translation.writeAttempt(reverse, 'It were raining.', false),
    );
    expect(draft.status).toBe('draft');
    expect(
      await first.translation.writeAttempt(draft, '  ', true),
    ).toMatchObject({ error: { code: 'required' } });
    expect(first.fake.calls).toHaveLength(0);

    connection.close();
    connection = openTestDatabase(path);
    const reopened = await start(connection.database, () => response);
    expect(
      unwrap(await reopened.translation.open(location, 'reverse')),
    ).toEqual(draft);
    const submitted = unwrap(
      await reopened.translation.writeAttempt(draft, draft.userAnswer, true),
    );
    expect(
      unwrap(
        await reopened.translation.writeAttempt(draft, draft.userAnswer, true),
      ),
    ).toEqual(submitted);
    expect(
      await reopened.translation.writeAttempt(draft, 'Changed', true),
    ).toMatchObject({ error: { code: 'conflict' } });
    expect(
      await reopened.translation.grade(submitted.id, {
        ...consent(),
        discloseExternalProcessing: false,
      }),
    ).toMatchObject({ error: { code: 'ai', reason: 'consentRequired' } });
    expect(reopened.fake.calls).toHaveLength(0);
    expect(
      await reopened.translation.grade(submitted.id, consent()),
    ).toMatchObject({ error: { code: 'ai', reason: 'offline' } });

    response = {
      kind: 'right',
      value: { metadata, output: { ...payload, score: 140 } },
    };
    expect(
      await reopened.translation.grade(submitted.id, consent()),
    ).toMatchObject({ error: { code: 'ai', reason: 'invalidResponse' } });
    expect(
      unwrap(await reopened.translation.readResult(submitted.id)).assessments,
    ).toEqual([]);

    response = { kind: 'right', value: { metadata, output: payload } };
    expect(
      unwrap(await reopened.translation.grade(submitted.id, consent())).output
        .score,
    ).toBeNull();
    unwrap(await reopened.translation.grade(submitted.id, consent()));
    expect(reopened.fake.calls[2].input).toEqual({
      userAnswer: 'It were raining.',
      referenceText: 'Trời đang mưa.',
      sourceLanguage: 'vi',
      targetLanguage: 'en',
    });

    const current = unwrap(await reopened.reader.read(material.id));
    unwrap(
      await reopened.library.save(
        { ...source, sourceText: 'A new lesson.' },
        material,
        true,
      ),
    );
    const newVersion = unwrap(await reopened.reader.read(material.id));
    expect(newVersion.contentVersion).toBe(2);
    expect(
      unwrap(
        await reopened.translation.list({
          materialId: material.id,
          contentVersion: 2,
        }),
      ),
    ).toEqual([]);
    expect(
      await reopened.translation.list({
        materialId: material.id,
        contentVersion: current.contentVersion,
      }),
    ).toMatchObject({ error: { code: 'stale' } });
    expect(
      await reopened.translation.writeAttempt(forward, 'Lỗi thời.', true),
    ).toMatchObject({ error: { code: 'stale' } });

    connection.close();
    connection = openTestDatabase(path);
    const final = await start(connection.database);
    const history = unwrap(await final.translation.history(material.id));
    expect(history.items.map(item => item.id)).toEqual([submitted.id]);
    const result = unwrap(await final.translation.readResult(submitted.id));
    expect(result.attempt).toEqual(submitted);
    expect(result.assessments.map(item => item.output)).toEqual([
      payload,
      payload,
    ]);
    const otherScope = final.app.translation(
      { ...final.scope, languageProfileId: 'missing' },
      pair,
      async () => null,
    );
    expect(await otherScope.readResult(submitted.id)).toMatchObject({
      error: { code: 'notFound' },
    });
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('migration 7 rollback khi gặp xung đột và giữ hồ sơ, cache schema 6', async () => {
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
      ])
        await tx.execute(statement);
      await tx.execute('PRAGMA user_version = 6');
    });
    const local = createSqliteLocalProfileRepository(database, now);
    const workspace = await seedLegacyWorkspace(database, now);
    await database.execute(
      "INSERT INTO ai_cache VALUES (?, 'translate', ?, 1, '{}', ?)",
      [workspace.profile.id, 'a'.repeat(64), now().toISOString()],
    );
    await database.execute('CREATE TABLE assessments (legacy TEXT)');
    await database.execute("INSERT INTO assessments VALUES ('keep')");
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 6 },
    ]);
    expect(
      (
        await database.execute(
          "SELECT name FROM sqlite_master WHERE name IN ('translations', 'practice_attempts')",
        )
      ).rows,
    ).toEqual([]);
    expect(
      (await database.execute('SELECT legacy FROM assessments')).rows,
    ).toEqual([{ legacy: 'keep' }]);
    await database.execute('DROP TABLE assessments');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 36 },
    ]);
    expect(
      (await database.execute('SELECT owner_id FROM ai_cache')).rows,
    ).toEqual([{ owner_id: workspace.profile.id }]);
    expect(unwrap(await local.initialize())).toMatchObject(workspace);
  } finally {
    close();
  }
});
