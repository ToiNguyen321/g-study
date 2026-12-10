/// <reference types="node" />

import { createHash } from 'node:crypto';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import baseline from '../test-utils/fixtures/upgrades/1.0.0-build3/baseline.json';
import { openTestDatabase } from '../test-utils/open-test-database';

const fixture = path.resolve(
  __dirname,
  '../test-utils/fixtures/upgrades/1.0.0-build3',
);
const hash = (file: string) =>
  createHash('sha256').update(readFileSync(file)).digest('hex');

/** Historical input stays frozen: future migrations must upgrade a copy, never
 * recreate this database using the new schema and call that an upgrade test.
 */
test('1.0.0 build 3 upgrades preserve historical learner rows, media and backup data', async () => {
  for (const [file, expected] of Object.entries(baseline.files)) {
    expect(hash(path.join(fixture, file))).toBe(expected);
  }
  for (const [file, expected] of Object.entries(baseline.migrationHashes)) {
    expect(
      hash(
        path.resolve(
          __dirname,
          '../src/data/datasources/local/sqlite/migrations',
          file,
        ),
      ),
    ).toBe(expected);
  }
  const directory = mkdtempSync(path.join(tmpdir(), 'gstudy-upgrade-'));
  const target = path.join(directory, 'app.sqlite');
  copyFileSync(path.join(fixture, 'app.sqlite'), target);
  const old = openTestDatabase(target);
  const fresh = openTestDatabase();
  try {
    expect((await old.database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: baseline.databaseVersion },
    ]);
    await migrateLocalDatabase(fresh.database);
    const current = await fresh.database.execute('PRAGMA user_version');
    for (let pass = 0; pass < 2; pass++) {
      await migrateLocalDatabase(old.database);
      expect((await old.database.execute('PRAGMA user_version')).rows).toEqual(
        current.rows,
      );
      for (const [table, expected] of Object.entries(baseline.tables)) {
        // Select historical columns: additive future columns may have defaults.
        // Identifiers are frozen repository fixture keys, never external input.
        const columns = Object.keys(expected[0]);
        const sql = `SELECT ${columns
          .map(name => `"${name}"`)
          .join(',')} FROM "${table}"`;
        const result = await old.database.execute(sql);
        expect(result.rows).toHaveLength(expected.length);
        expect(result.rows).toEqual(
          expect.arrayContaining<Record<string, unknown>>(expected),
        );
      }
      expect(
        (await old.database.execute('PRAGMA foreign_key_check')).rows,
      ).toEqual([]);
      expect(
        (await old.database.execute('PRAGMA integrity_check')).rows,
      ).toEqual([{ integrity_check: 'ok' }]);
    }
    const backup = createSqliteBackupRepository(old.database);
    const snapshot = await backup.readSnapshot();
    if (snapshot.kind === 'left') throw new Error(snapshot.error.code);
    expect(snapshot.value.audioAssets).toHaveLength(2);
    expect((await backup.restoreSnapshot(snapshot.value)).kind).toBe('right');
    expect(await backup.readSnapshot()).toEqual(snapshot);
    for (const [file, expected] of Object.entries(baseline.files)) {
      expect(hash(path.join(fixture, file))).toBe(expected);
    }
  } finally {
    old.close();
    fresh.close();
    rmSync(directory, { recursive: true, force: true });
  }
});
