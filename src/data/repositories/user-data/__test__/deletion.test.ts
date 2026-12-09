import { createLocalApp } from '@/di/local-app';
import { createUserDataDeletionRepository } from '../sqlite-user-data-deletion';
import {
  createUserDataDeletion,
  UserDataDeletionPendingError,
} from '@/domain/user-data/deletion';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { createUpdateRepository } from '@/data/repositories/remote-updates/cache';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';
import { parseManifest } from '@/domain/remote-updates/contract';

const now = () => new Date('2026-12-10T01:00:00Z');
let connection: ReturnType<typeof openTestDatabase>;
beforeEach(() => {
  connection = openTestDatabase();
});
afterEach(() => connection.close());
async function seed() {
  const app = createLocalApp(async () => connection.database, now);
  const initialized = await app.initialize();
  if (initialized.kind === 'left') throw initialized.error;
  const workspace = initialized.value;
  const saved = await app
    .library({
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    })
    .save(
      { title: 'Private reading', tags: [], sourceText: 'Private sentence.' },
      null,
    );
  if (saved.kind === 'left') throw saved.error;
  await connection.database.execute(
    `INSERT INTO ai_cache(owner_id,task,cache_key,schema_version,payload,created_at) VALUES(?,'translate',?,1,'{"translatedText":"private"}',?)`,
    [workspace.profile.id, 'a'.repeat(64), now().toISOString()],
  );
  await connection.database.execute(
    "INSERT INTO dictionary_registry VALUES(1,'english','1','full.sqlite',?)",
    ['b'.repeat(64)],
  );
  const manifest = parseManifest(remoteFixture('manifest'));
  manifest.app.android = {
    latestVersion: '1.0.2',
    latestBuild: 3,
    minSupportedVersion: '1.0.1',
    minSupportedBuild: 2,
    forceUpdate: true,
    storeUrl:
      'https://play.google.com/store/apps/details?id=com.danik.gstudy.en',
  };
  await createUpdateRepository(connection.database).commitAppPolicy(
    JSON.stringify(manifest),
    () => true,
  );
  return workspace;
}

test('removes learner data atomically, preserves dictionary registry/force policy, and boot creates a new default profile after cleanup', async () => {
  const previous = await seed();
  const repository = createUserDataDeletionRepository(connection.database);
  const cleanup = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const deletion = createUserDataDeletion(repository, cleanup);
  await Promise.all([deletion.delete(), deletion.delete()]);
  expect(cleanup).toHaveBeenCalledTimes(1);
  for (const table of [
    'materials',
    'segments',
    'local_profiles',
    'app_settings',
    'ai_cache',
  ])
    expect(
      (await connection.database.execute(`SELECT * FROM ${table}`)).rows,
    ).toEqual([]);
  expect(await repository.pending()).toBe(false);
  expect(
    (await connection.database.execute('SELECT * FROM dictionary_registry'))
      .rows,
  ).toHaveLength(1);
  expect(
    (await createUpdateRepository(connection.database).readAppPolicy())!,
  ).toContain('"forceUpdate":true');
  expect(
    (await connection.database.execute('PRAGMA foreign_key_check')).rows,
  ).toEqual([]);
  const next = await createLocalApp(
    async () => connection.database,
    now,
    cleanup,
  ).initialize();
  if (next.kind === 'left') throw next.error;
  expect(next.value.profile.id).not.toBe(previous.profile.id);
  expect(next.value.settings.onboardingCompleted).toBe(false);
});

test('cleanup failure retains durable intent and blocks bootstrap until a later process completes recovery', async () => {
  await seed();
  const cleanup = jest
    .fn<Promise<void>, []>()
    .mockRejectedValue(new Error('file locked'));
  const repository = createUserDataDeletionRepository(connection.database);
  await expect(
    createUserDataDeletion(repository, cleanup).delete(),
  ).rejects.toBeInstanceOf(UserDataDeletionPendingError);
  expect(await repository.pending()).toBe(true);
  const failingProcess = createLocalApp(
    async () => connection.database,
    now,
    cleanup,
  );
  expect((await failingProcess.initialize()).kind).toBe('left');
  expect(
    (await connection.database.execute('SELECT * FROM local_profiles')).rows,
  ).toEqual([]);
  cleanup.mockResolvedValue(undefined);
  const restart = createLocalApp(async () => connection.database, now, cleanup);
  expect((await restart.initialize()).kind).toBe('right');
  expect(await repository.pending()).toBe(false);
});

test('failed DB mutation rolls back the deletion intent and the original learner graph, without starting file cleanup', async () => {
  const previous = await seed();
  const failingDb: SqliteDatabase = {
    execute: connection.database.execute,
    transaction: work =>
      connection.database.transaction(tx =>
        work({
          execute: async (sql, parameters) => {
            if (sql === 'DELETE FROM materials')
              throw new Error('disk failure');
            return tx.execute(sql, parameters);
          },
        }),
      ),
  };
  const cleanup = jest.fn<Promise<void>, []>();
  await expect(
    createUserDataDeletion(
      createUserDataDeletionRepository(failingDb),
      cleanup,
    ).delete(),
  ).rejects.toThrow('disk failure');
  expect(cleanup).not.toHaveBeenCalled();
  expect(
    (await connection.database.execute('SELECT id FROM local_profiles')).rows,
  ).toEqual([{ id: previous.profile.id }]);
  expect(
    (await connection.database.execute('SELECT title FROM materials')).rows,
  ).toEqual([{ title: 'Private reading' }]);
  expect(
    await createUserDataDeletionRepository(connection.database).pending(),
  ).toBe(false);
  expect(
    (await connection.database.execute('PRAGMA foreign_key_check')).rows,
  ).toEqual([]);
});
