import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseManifest } from '../contract';
import { requiredAppUpdate } from '../notices';
import { createUpdateChecker } from '../checker';
import { createUpdateRepository } from '@/data/repositories/remote-updates/cache';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { remoteFixture } from '../../../../test-utils/remote-update-fixtures';
import { openTestDatabase } from '../../../../test-utils/open-test-database';

const play =
  'https://play.google.com/store/apps/details?id=com.danik.gstudy.en';
function mandatory() {
  const m = parseManifest(remoteFixture('manifest'));
  m.revision = 2;
  m.app.android = {
    latestVersion: '1.0.2',
    latestBuild: 3,
    minSupportedVersion: '1.0.1',
    minSupportedBuild: 2,
    storeUrl: play,
    forceUpdate: true,
  };
  return m;
}

describe('mandatory app policy and native-upgrade recovery', () => {
  it('keeps legacy cached force policies readable while new minimum policies allow supported builds below latest', () => {
    const m = mandatory();
    expect(requiredAppUpdate(m, 'android', { build: '2' })).toBeNull();
    delete m.app.android!.minSupportedBuild;
    delete m.app.android!.minSupportedVersion;
    expect(requiredAppUpdate(m, 'android', { build: '2' })).not.toBeNull();
    expect(requiredAppUpdate(m, 'android', { build: '3' })).toBeNull();
  });
  it('validates the minimum pair, numeric version order and both release bounds', () => {
    const release = mandatory().app.android!;
    const parse = (patch: object) =>
      parseManifest(
        JSON.stringify({
          ...mandatory(),
          app: { ios: null, android: { ...release, ...patch } },
        }),
      );
    for (const patch of [
      { minSupportedVersion: null },
      { minSupportedBuild: null },
      { minSupportedVersion: null, minSupportedBuild: null },
      { minSupportedBuild: 0 },
      { minSupportedBuild: 1.5 },
      { minSupportedBuild: 4 },
      { minSupportedBuild: Number.MAX_SAFE_INTEGER + 1 },
      { minSupportedVersion: '1.0.10' },
      { minSupportedVersion: '1.0.9007199254740992' },
    ])
      expect(() => parse(patch)).toThrow();
    expect(
      parse({ latestVersion: '1.0.10', minSupportedVersion: '1.0.2' }).app
        .android!.minSupportedVersion,
    ).toBe('1.0.2');
    expect(
      parse({
        forceUpdate: false,
        minSupportedVersion: null,
        minSupportedBuild: null,
      }).app.android!.minSupportedBuild,
    ).toBeNull();
  });
  test.each([
    ['1', true],
    ['2', false],
    ['3', false],
    ['10', false],
    [undefined, true],
    ['invalid', true],
  ] as const)(
    'installed build %s blocks=%s even when the saved force flag remains true',
    (build, blocked) => {
      expect(
        requiredAppUpdate(mandatory(), 'android', { build }) !== null,
      ).toBe(blocked);
    },
  );
  it('keeps iOS and Android release requirements independent', () => {
    const m = mandatory();
    expect(requiredAppUpdate(m, 'ios', { build: '1' })).toBeNull();
    m.app.ios = {
      latestVersion: '9.0',
      latestBuild: 9,
      storeUrl: 'https://apps.apple.com/app/id123456789',
      forceUpdate: true,
    };
    expect(requiredAppUpdate(m, 'ios', { build: '9' })).toBeNull();
    expect(requiredAppUpdate(m, 'android', { build: '9' })).toBeNull();
    expect(requiredAppUpdate(m, 'ios', { build: '8' })).not.toBeNull();
  });
  test.each([undefined, false])(
    'does not block optional releases (forceUpdate=%s)',
    forceUpdate => {
      const m = mandatory();
      m.app.android!.forceUpdate = forceUpdate;
      expect(requiredAppUpdate(m, 'android', { build: '1' })).toBeNull();
    },
  );
  it('requires a boolean force flag and an actionable Store URL', () => {
    for (const release of [
      { ...mandatory().app.android, forceUpdate: 'true' },
      { ...mandatory().app.android, storeUrl: null },
      { latestVersion: '2.0', latestBuild: 2, forceUpdate: true },
    ])
      expect(() =>
        parseManifest(
          JSON.stringify({
            ...mandatory(),
            app: { ios: null, android: release },
          }),
        ),
      ).toThrow();
  });

  it('persists policy before a failing catalog and reloads it from a closed/reopened SQLite file offline', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'gstudy-force-'));
    const path = join(directory, 'qa.sqlite');
    let db = openTestDatabase(path);
    try {
      await migrateLocalDatabase(db.database);
      const policy = mandatory();
      const repo = createUpdateRepository(db.database);
      const checker = createUpdateChecker(repo, async url => {
        if (url.endsWith('manifest.json')) return JSON.stringify(policy);
        throw new Error('catalog network failure');
      });
      await checker.refresh(true);
      expect(checker.getSnapshot().cache).toBeNull();
      expect(checker.getSnapshot().appPolicy?.app.android?.forceUpdate).toBe(
        true,
      );
      db.close();
      db = openTestDatabase(path);
      const network = jest.fn(async () => {
        throw new Error('offline');
      });
      const restartedRepo = createUpdateRepository(db.database);
      const restarted = createUpdateChecker(restartedRepo, network);
      restarted.setConnectivity(false);
      await restarted.hydrate();
      await restarted.checkAtStartup();
      expect(network).not.toHaveBeenCalled();
      expect(
        requiredAppUpdate(restarted.getSnapshot().appPolicy, 'android', {
          build: '1',
        }),
      ).not.toBeNull();
      expect(
        requiredAppUpdate(restarted.getSnapshot().appPolicy, 'android', {
          build: '2',
        }),
      ).toBeNull();
      expect(
        requiredAppUpdate(restarted.getSnapshot().appPolicy, 'android', {
          build: '3',
        }),
      ).toBeNull();
      expect(
        JSON.parse((await restartedRepo.readAppPolicy())!).app.android
          .forceUpdate,
      ).toBe(true);
    } finally {
      db.close();
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('rejects stale/changed same-revision policies, rolls back cancellation and accepts an explicit newer revocation', async () => {
    const db = openTestDatabase();
    try {
      await migrateLocalDatabase(db.database);
      const repo = createUpdateRepository(db.database),
        m = mandatory();
      const raw = JSON.stringify(m);
      await repo.commitAppPolicy(raw, () => true);
      m.app.android!.forceUpdate = false;
      await expect(
        repo.commitAppPolicy(JSON.stringify(m), () => true),
      ).rejects.toThrow('revisionConflict');
      m.revision = 1;
      await expect(
        repo.commitAppPolicy(JSON.stringify(m), () => true),
      ).rejects.toThrow('revisionConflict');
      expect(await repo.readAppPolicy()).toBe(raw);
      m.revision = 3;
      let checks = 0;
      await expect(
        repo.commitAppPolicy(JSON.stringify(m), () => ++checks === 1),
      ).rejects.toThrow('canceled');
      expect(await repo.readAppPolicy()).toBe(raw);
      await repo.commitAppPolicy(JSON.stringify(m), () => true);
      const restarted = createUpdateChecker(repo, async () => {
        throw new Error('offline');
      });
      await restarted.hydrate();
      expect(
        requiredAppUpdate(restarted.getSnapshot().appPolicy, 'android', {
          build: '1',
        }),
      ).toBeNull();
    } finally {
      db.close();
    }
  });
  it('adds policy storage when upgrading schema35 without modifying existing cache or learner rows', async () => {
    const db = openTestDatabase();
    try {
      await migrateLocalDatabase(db.database);
      const initialized = await createSqliteLocalProfileRepository(
        db.database,
        () => new Date('2026-12-09T15:00:00Z'),
      ).initialize();
      expect(initialized.kind).toBe('right');
      const profiles = await db.database.execute(
        'SELECT * FROM local_profiles',
      );
      await createUpdateRepository(db.database).commit(
        {
          manifestRaw: remoteFixture('manifest'),
          catalogRaw: remoteFixture('catalog'),
          lastSuccess: '2026-12-09T15:00:00Z',
        },
        null,
        () => true,
      );
      await db.database.execute('DROP TABLE user_data_deletion');
      await db.database.execute('DROP TABLE remote_app_update_policy');
      await db.database.execute('PRAGMA user_version = 35');
      const before = await db.database.execute(
        'SELECT * FROM remote_update_cache',
      );
      await migrateLocalDatabase(db.database);
      expect((await db.database.execute('PRAGMA user_version')).rows).toEqual([
        { user_version: 37 },
      ]);
      expect(
        await db.database.execute('SELECT * FROM remote_update_cache'),
      ).toEqual(before);
      expect(await db.database.execute('SELECT * FROM local_profiles')).toEqual(
        profiles,
      );
      expect(
        await createUpdateRepository(db.database).readAppPolicy(),
      ).toBeNull();
      expect(
        (await db.database.execute('PRAGMA foreign_key_check')).rows,
      ).toEqual([]);
    } finally {
      db.close();
    }
  });
});
