/// <reference types="node" />
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createLocalApp } from '@/di/local-app';
import { createSqliteIdentityRepository } from '../sqlite-identity-repository';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';

const now = () => new Date('2026-12-06T12:00:00.000Z');

test('T22 reuses the real owner across restart and never replaces the first local date with a later device clock', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-t22-identity-'));
  const file = join(directory, 'identity.sqlite');
  let connection = openTestDatabase(file);
  try {
    const app = createLocalApp(async () => connection.database, now);
    const workspace = await app.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    const first = await app.identity();
    expect(first).toEqual({
      kind: 'right',
      value: {
        ownerId: workspace.value.profile.id,
        firstLocalSeenAt: workspace.value.profile.createdAt,
        firstObservedAppVersion: null,
        accountId: null,
        evidenceSource: 'localProfile',
      },
    });
    connection.close();
    connection = openTestDatabase(file);
    const reopened = createLocalApp(
      async () => connection.database,
      () => new Date('2040-01-01T00:00:00.000Z'),
    );
    await reopened.initialize();
    expect(await reopened.identity()).toEqual(first);
    expect(
      (
        await connection.database.execute(
          'SELECT count(*) AS count FROM local_profiles',
        )
      ).rows[0].count,
    ).toBe(1);
    expect(reopened.access.getAccess('reader.reading').allowed).toBe(true);
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('T22 reads restored owner evidence live and does not import self-declared commercial rights', async () => {
  const connection = openTestDatabase();
  try {
    const app = createLocalApp(async () => connection.database, now);
    await app.initialize();
    const identity = await app.identity();
    const backup = createSqliteBackupRepository(connection.database);
    const snapshot = await backup.readSnapshot();
    if (snapshot.kind === 'left') throw snapshot.error;
    const imported = {
      ...snapshot.value,
      localProfile: {
        ...snapshot.value.localProfile,
        plan: 'premium',
        account_id: 'untrusted-account',
        legacy_grant: 'self-declared-fixture',
      },
    };
    expect((await backup.restoreSnapshot(imported)).kind).toBe('right');
    expect(await app.identity()).toEqual(identity);
    const restored = await backup.readSnapshot();
    if (restored.kind === 'left') throw restored.error;
    expect(restored.value.localProfile).not.toHaveProperty('plan');
    expect(restored.value.localProfile).not.toHaveProperty('account_id');
    expect(restored.value.localProfile).not.toHaveProperty('legacy_grant');
    expect(app.access.getAccess('dictionary.full')).toMatchObject({
      allowed: true,
      reason: 'monetizationDisabled',
    });
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
  }
});

test('T22 does not create an owner or timestamp as a side effect of an identity read', async () => {
  const connection = openTestDatabase();
  try {
    const repository = createSqliteIdentityRepository(connection.database);
    expect((await repository.read()).kind).toBe('left');
    expect(
      (
        await connection.database.execute(
          "SELECT name FROM sqlite_master WHERE type='table'",
        )
      ).rows,
    ).toEqual([]);
    const app = createLocalApp(async () => connection.database, now);
    expect((await app.identity()).kind).toBe('left');
  } finally {
    connection.close();
  }
});
