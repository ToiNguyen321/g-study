import { createNoticeRepository, createUpdateRepository } from '../cache';
import { buildAppNotice } from '@/domain/remote-updates/notices';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';

const now = () => new Date('2026-12-09T12:00:00Z');
let db: ReturnType<typeof openTestDatabase>;
beforeEach(async () => {
  db = openTestDatabase();
  await migrateLocalDatabase(db.database);
  await createUpdateRepository(db.database).commit(
    {
      manifestRaw: remoteFixture('manifest'),
      catalogRaw: remoteFixture('catalog'),
      lastSuccess: now().toISOString(),
    },
    null,
    () => true,
  );
});
afterEach(() => db.close());

test('claims a toast once across repository restart and rechecks, preserving unread inbox state', async () => {
  const repository = createNoticeRepository(db.database, now);
  const claims = await Promise.all([
    repository.claimPresentation(null, () => true),
    repository.claimPresentation(null, () => true),
  ]);
  expect(claims.map(items => items.length).sort()).toEqual([0, 1]);
  expect((await repository.list())[0].read).toBe(false);
  const restarted = createNoticeRepository(db.database, now);
  await createUpdateRepository(db.database).commit(
    {
      manifestRaw: remoteFixture('manifest'),
      catalogRaw: remoteFixture('catalog'),
      lastSuccess: now().toISOString(),
    },
    1,
    () => true,
  );
  expect(await restarted.claimPresentation(null, () => true)).toEqual([]);
  expect(await restarted.list()).toHaveLength(1);
});

test('rolls back a background claim and app insertion, then keeps separate app versions and excludes read/dismissed notices', async () => {
  const repository = createNoticeRepository(db.database, now);
  const release = buildAppNotice(
    'android',
    { latestVersion: '2.0', latestBuild: 2 },
    now().toISOString(),
  );
  let calls = 0;
  await expect(
    repository.claimPresentation(release, () => ++calls === 1),
  ).rejects.toThrow('canceled');
  expect(await repository.list()).toHaveLength(1);
  const [content] = await repository.list();
  await repository.read(content.id);
  expect(
    (await repository.claimPresentation(release, () => true)).map(n => n.id),
  ).toEqual([release.id]);
  expect(await repository.claimPresentation(release, () => true)).toEqual([]);
  await repository.dismiss(release.id);
  expect(await repository.claimPresentation(release, () => true)).toEqual([]);
  const newer = buildAppNotice(
    'android',
    { latestVersion: '2.1', latestBuild: 3 },
    now().toISOString(),
  );
  expect(
    (await repository.claimPresentation(newer, () => true)).map(n => n.id),
  ).toEqual([newer.id]);
});

test('upgrades schema 34 without losing notices or read/dismiss state', async () => {
  const repository = createNoticeRepository(db.database, now);
  const [notice] = await repository.list();
  await repository.read(notice.id);
  // Recreate the actual schema-34 boundary only in the disposable test database.
  await db.database.execute(
    'ALTER TABLE remote_update_notices DROP COLUMN presented_at',
  );
  await db.database.execute('DROP TABLE user_data_deletion');
  await db.database.execute('DROP TABLE remote_app_update_policy');
  await db.database.execute('PRAGMA user_version=34');
  await migrateLocalDatabase(db.database);
  expect((await repository.list())[0]).toMatchObject({
    id: notice.id,
    read: true,
  });
  expect(await repository.claimPresentation(null, () => true)).toEqual([]);
  expect((await db.database.execute('PRAGMA foreign_key_check')).rows).toEqual(
    [],
  );
});

test('app popup claims only the current version and leaves content for its own presentation', async () => {
  const repository = createNoticeRepository(db.database, now);
  const release = buildAppNotice(
    'android',
    { latestVersion: '1.0.1', latestBuild: 2 },
    now().toISOString(),
  );
  expect(
    (await repository.claimPresentation(release, () => true, 'app')).map(
      n => n.id,
    ),
  ).toEqual([release.id]);
  const sameVersion = buildAppNotice(
    'android',
    { latestVersion: '1.0.1', latestBuild: 3 },
    now().toISOString(),
  );
  expect(
    await repository.claimPresentation(sameVersion, () => true, 'app'),
  ).toEqual([]);
  const content = await repository.claimPresentation(
    null,
    () => true,
    'content',
  );
  expect(content).toHaveLength(1);
  expect(content[0].kind).toBe('learning-content');
  expect((await repository.list()).every(n => !n.read)).toBe(true);
});
