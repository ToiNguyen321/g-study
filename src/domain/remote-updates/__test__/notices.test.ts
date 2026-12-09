import { diffCatalog, availableAppUpdate } from '../notices';
import { parseManifest, parseRemoteCatalog } from '../contract';
import { createUpdateChecker } from '../checker';
import {
  createNoticeRepository,
  createUpdateRepository,
} from '@/data/repositories/remote-updates/cache';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { openTestDatabase } from '../../../../test-utils/open-test-database';
import {
  metadataFixture,
  remoteFixture,
} from '../../../../test-utils/remote-update-fixtures';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

const now = () => new Date('2026-12-09T12:00:00Z');
describe('catalog changes and durable in-app news', () => {
  test.each(['add100', 'update10', 'replace10'])(
    'diffs %s by identities and versions even when totals are unchanged',
    kind => {
      const first = metadataFixture();
      const before = parseRemoteCatalog(first.catalogRaw, first.manifest);
      const after = metadataFixture(2, kind === 'add100' ? 200 : 100);
      for (let i = 0; i < 10; i++) {
        if (kind === 'update10') after.source.lessons[i].version++;
        if (kind === 'replace10')
          after.source.lessons[i].lessonId = `replacement-${i}`;
      }
      const raw = JSON.stringify(after.source),
        bytes = encodeUtf8(raw);
      after.manifest.learningContent.byteLength = bytes.length;
      after.manifest.learningContent.sha256 = sha256Hex(bytes);
      const delta = diffCatalog(
        before,
        parseRemoteCatalog(raw, after.manifest),
      );
      expect(delta).toEqual({
        available: null,
        added: kind === 'add100' ? 100 : kind === 'replace10' ? 10 : 0,
        updated: kind === 'update10' ? 10 : 0,
        removed: kind === 'replace10' ? 10 : 0,
      });
    },
  );

  it('announces availability once, preserves read/dismiss after recheck and publishes no personal mutation', async () => {
    const db = openTestDatabase();
    try {
      await migrateLocalDatabase(db.database);
      const f = metadataFixture();
      const repo = createUpdateRepository(db.database),
        notices = createNoticeRepository(db.database, now);
      const fetch = async (url: string) =>
        url.endsWith('manifest.json') ? f.manifestRaw() : f.catalogRaw;
      const checker = createUpdateChecker(repo, fetch, now);
      await checker.refresh();
      const [notice] = await notices.list();
      expect(notice.vi.message).toContain('100');
      expect(notice.vi.message).not.toContain('100 học liệu mới');
      await notices.read(notice.id);
      expect((await notices.list())[0].read).toBe(true);
      const restarted = createUpdateChecker(repo, fetch, now);
      await restarted.refresh(true);
      expect(await notices.list()).toHaveLength(1);
      expect((await notices.list())[0].read).toBe(true);
      await notices.dismiss(notice.id);
      await restarted.refresh(true);
      expect(await notices.list()).toEqual([]);
      expect(
        (await db.database.execute('SELECT * FROM materials')).rows,
      ).toEqual([]);
      expect(
        (await db.database.execute('SELECT * FROM review_cards')).rows,
      ).toEqual([]);
    } finally {
      db.close();
    }
  });

  it('shows app updates only with usable installed native metadata and the correct platform build', () => {
    const m = parseManifest(remoteFixture('manifest'));
    expect(
      availableAppUpdate(m, 'ios', { version: '1.0', build: '1' }),
    ).toBeNull();
    m.app.ios = { latestVersion: '2.0.0', latestBuild: 5 };
    m.app.android = { latestVersion: '3.0.0', latestBuild: 7 };
    expect(
      availableAppUpdate(m, 'ios', { version: '1.0', build: '4' })?.latestBuild,
    ).toBe(5);
    expect(
      availableAppUpdate(m, 'android', { version: '1.0', build: '6' })
        ?.latestBuild,
    ).toBe(7);
    expect(
      availableAppUpdate(m, 'ios', { version: '1.0', build: '5' }),
    ).toBeNull();
    expect(availableAppUpdate(m, 'ios', { build: '4' })).toBeNull();
    expect(
      availableAppUpdate(m, 'ios', { version: 'unknown', build: '4' }),
    ).toBeNull();
  });
});
