import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createUpdateChecker } from '../checker';
import type { RemoteTransport, UpdateCache } from '../checker';
import { parseManifest, parseRemoteCatalog } from '../contract';
import { createUpdateRepository } from '@/data/repositories/remote-updates/cache';
import { openTestDatabase } from '../../../../test-utils/open-test-database';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

const raw = (name: string) =>
  readFileSync(
    resolve(
      __dirname,
      '../../../../test-utils/fixtures/remote-updates',
      name + '.json',
    ),
    'utf8',
  );
const manifestRaw = raw('manifest'),
  catalogRaw = raw('catalog');
const date = new Date('2026-12-09T10:00:00Z');
let db: ReturnType<typeof openTestDatabase>;
beforeEach(async () => {
  db = openTestDatabase();
  await migrateLocalDatabase(db.database);
});
afterEach(() => db.close());
const network = () =>
  jest.fn<ReturnType<RemoteTransport>, Parameters<RemoteTransport>>(async url =>
    url.endsWith('manifest.json') ? manifestRaw : catalogRaw,
  );

describe('foreground metadata update flow', () => {
  it('checks once per process at cold start despite fresh cache, then skips foreground/reconnect callers', async () => {
    const repo = createUpdateRepository(db.database),
      fetch = network();
    await repo.commit(
      { manifestRaw, catalogRaw, lastSuccess: date.toISOString() },
      null,
      () => true,
    );
    const checker = createUpdateChecker(
      repo,
      fetch,
      () => new Date(date.getTime() + 60000),
    );
    await Promise.all([checker.checkAtStartup(), checker.checkAtStartup()]);
    expect(fetch).toHaveBeenCalledTimes(1);
    checker.invalidate();
    checker.setConnectivity(true);
    await checker.checkAtStartup();
    expect(fetch).toHaveBeenCalledTimes(1);
    const restarted = createUpdateChecker(
      repo,
      fetch,
      () => new Date(date.getTime() + 120000),
    );
    await restarted.checkAtStartup();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('waits when startup is known offline and does not repeat a failed automatic attempt', async () => {
    const fetch = network(),
      checker = createUpdateChecker(
        createUpdateRepository(db.database),
        fetch,
        () => date,
      );
    checker.setConnectivity(false);
    await checker.checkAtStartup();
    expect(fetch).not.toHaveBeenCalled();
    checker.setConnectivity(true);
    fetch.mockRejectedValueOnce({ code: 'network' });
    await checker.checkAtStartup();
    expect(checker.getSnapshot().error).toBe('network');
    await checker.checkAtStartup();
    expect(fetch).toHaveBeenCalledTimes(1);
    await checker.refresh(true);
    expect(checker.getSnapshot().error).toBeNull();
  });

  it('repairs a corrupt reconstructible catalog instead of permanently conflicting with its old manifest', async () => {
    await db.database.execute(
      'INSERT INTO remote_update_cache(singleton,manifest_raw,catalog_raw,last_success) VALUES(1,?,?,?)',
      [manifestRaw, '{}', date.toISOString()],
    );
    const checker = createUpdateChecker(
      createUpdateRepository(db.database),
      network(),
      () => date,
    );
    await checker.refresh(true);
    expect(checker.getSnapshot().error).toBeNull();
    expect(checker.getSnapshot().catalog?.items).toHaveLength(30);
  });

  it('does not start requests while restore is suspended and retries a failed local hydration', async () => {
    const repo = createUpdateRepository(db.database),
      fetch = network();
    jest.spyOn(repo, 'read').mockRejectedValueOnce(new Error('storage'));
    const checker = createUpdateChecker(repo, fetch, () => date);
    await checker.refresh();
    expect(checker.getSnapshot().error).toBe('unavailable');
    const resume = checker.suspend();
    await checker.refresh(true);
    expect(fetch).not.toHaveBeenCalled();
    resume();
    await checker.refresh(true);
    expect(checker.getSnapshot().catalog?.items).toHaveLength(30);
  });
  it('joins cold-start/reconnect/manual callers, commits both indexes and reloads offline without item downloads', async () => {
    const fetch = network();
    const repository = createUpdateRepository(db.database);
    const checker = createUpdateChecker(repository, fetch, () => date);
    await Promise.all([
      checker.refresh(),
      checker.refresh(),
      checker.refresh(true),
    ]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(
      fetch.mock.calls.every(([url]) =>
        /(?:manifest|catalog)\.json$/.test(url),
      ),
    ).toBe(true);
    expect(checker.getSnapshot().catalog?.items).toHaveLength(30);
    expect(checker.getSnapshot().cache?.lastSuccess).toBe(date.toISOString());
    const offline = createUpdateChecker(
      repository,
      async () => {
        throw new Error('offline');
      },
      () => new Date(date.getTime() + 7200000),
    );
    await offline.refresh();
    expect(offline.getSnapshot().catalog?.items).toHaveLength(30);
    expect(offline.getSnapshot().error).toBe('unavailable');
    expect(offline.getSnapshot().refreshing).toBe(false);
  });

  it('always checks despite legacy opt-out, honors TTL and lets manual retry bypass it', async () => {
    await db.database.execute(
      'INSERT INTO remote_update_preferences(singleton,auto_check) VALUES(1,0)',
    );
    let clock = date;
    const fetch = network(),
      checker = createUpdateChecker(
        createUpdateRepository(db.database),
        fetch,
        () => clock,
      );
    await checker.refresh();
    expect(fetch).toHaveBeenCalledTimes(2);
    await checker.refresh();
    expect(fetch).toHaveBeenCalledTimes(2);
    clock = new Date(date.getTime() + 7200000);
    await checker.refresh();
    expect(fetch).toHaveBeenCalledTimes(3);
    await checker.refresh(true);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(fetch.mock.calls[3][0]).toMatch(/manifest.json$/);
  });

  test.each(['rollback', 'sameRevision', 'hash', 'schema', 'count', '304'])(
    'keeps both cached indexes after %s and succeeds on retry',
    async kind => {
      const repo = createUpdateRepository(db.database),
        fetch = network();
      const checker = createUpdateChecker(repo, fetch, () => date);
      await checker.refresh();
      const before = await repo.read();
      const m = JSON.parse(manifestRaw);
      m.revision = kind === 'rollback' ? 0 : kind === 'sameRevision' ? 1 : 2;
      if (kind === 'sameRevision')
        m.app.ios = { latestVersion: '2.0', latestBuild: 2 };
      if (kind === 'hash') m.learningContent.sha256 = '0'.repeat(64);
      if (kind === 'schema') m.schemaVersion = 2;
      if (kind === 'count') m.learningContent.lessonCount++;
      fetch.mockImplementation(async url => {
        if (kind === '304') throw new Error('HTTP 304');
        return url.endsWith('manifest.json') ? JSON.stringify(m) : catalogRaw;
      });
      await checker.refresh(true);
      expect(checker.getSnapshot().error).not.toBeNull();
      expect(await repo.read()).toEqual(before);
      // Valid app policy is persisted independently even if the learning catalog fails.
      // Recovery must publish a higher revision; replaying revision 1 would roll back that policy.
      const corrected = JSON.stringify({
        ...JSON.parse(manifestRaw),
        revision: 3,
      });
      fetch.mockImplementation(async url =>
        url.endsWith('manifest.json') ? corrected : catalogRaw,
      );
      await checker.refresh(true);
      expect(checker.getSnapshot().error).toBeNull();
    },
  );

  it('fences a late response during restore and can check again after cancellation', async () => {
    let finish!: (value: string) => void;
    const fetch = network();
    fetch.mockImplementationOnce(
      () =>
        new Promise(resolvePromise => {
          finish = resolvePromise;
        }),
    );
    const repo = createUpdateRepository(db.database),
      checker = createUpdateChecker(repo, fetch, () => date);
    const pending = checker.refresh();
    await new Promise<void>(resolvePromise => setImmediate(resolvePromise));
    checker.invalidate();
    finish(manifestRaw);
    await pending;
    expect((await repo.read()).cache).toBeNull();
    await checker.refresh(true);
    expect(checker.getSnapshot().catalog?.items).toHaveLength(30);
  });

  it('rolls back the SQLite cache write when lifecycle changes within the transaction', async () => {
    const repo = createUpdateRepository(db.database);
    const cache: UpdateCache = {
      manifestRaw,
      catalogRaw,
      lastSuccess: date.toISOString(),
    };
    let calls = 0;
    await expect(repo.commit(cache, null, () => ++calls === 1)).rejects.toThrow(
      'canceled',
    );
    expect((await repo.read()).cache).toBeNull();
    expect(
      (await db.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  });
});

describe('remote payload trust boundary', () => {
  test.each([
    '../catalog.json',
    '/catalog.json',
    'https://evil.test/catalog.json',
    'foo/%2e%2e/catalog.json',
    'foo\\catalog.json',
    'foo//catalog.json',
    'foo/catalog.json?q=1',
  ])('rejects unsafe relative path %s', path => {
    const m = JSON.parse(manifestRaw);
    m.learningContent.path = path;
    expect(() => parseManifest(JSON.stringify(m))).toThrow();
  });
  it('rejects duplicate identities, numeric overflow, untrusted locale and internal catalog despite a matching hash', () => {
    for (const kind of ['duplicate', 'overflow', 'locale', 'internal']) {
      const c = JSON.parse(catalogRaw),
        m = parseManifest(manifestRaw);
      if (kind === 'duplicate') c.lessons[1].lessonId = c.lessons[0].lessonId;
      if (kind === 'overflow')
        c.lessons[0].version = Number.MAX_SAFE_INTEGER + 1;
      if (kind === 'locale') c.targetLanguage = 'xx';
      if (kind === 'internal') c.internalOnly = true;
      const rawCatalog = JSON.stringify(c),
        bytes = encodeUtf8(rawCatalog);
      m.learningContent.byteLength = bytes.length;
      m.learningContent.sha256 = sha256Hex(bytes);
      expect(() => parseRemoteCatalog(rawCatalog, m)).toThrow();
    }
  });
});
