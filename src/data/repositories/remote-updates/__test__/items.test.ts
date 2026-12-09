import { createRemoteItems } from '../items';
import {
  parseManifest,
  parseRemoteCatalog,
} from '@/domain/remote-updates/contract';
import type { RemoteItem } from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import type { MaterialScope } from '@/domain/entities/material/material';
import { createLessonRepository } from '@/data/repositories/learning/lessons';
import { importCatalogDeck } from '@/data/repositories/learning/decks';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';

const now = () => new Date('2026-12-09T12:00:00Z');
const manifest = parseManifest(remoteFixture('manifest'));
const catalog = parseRemoteCatalog(remoteFixture('catalog'), manifest);
const lesson = catalog.items.find(i => i.kind === 'lesson')!;
const deck = catalog.items.find(i => i.kind === 'deck')!;
let db: ReturnType<typeof openTestDatabase>, scope: MaterialScope;
beforeEach(async () => {
  db = openTestDatabase();
  await migrateLocalDatabase(db.database);
  const workspace = await createSqliteLocalProfileRepository(
    db.database,
    now,
  ).initialize();
  if (workspace.kind === 'left') throw workspace.error;
  scope = {
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  };
});
afterEach(() => db.close());
const network = () =>
  jest.fn<ReturnType<RemoteTransport>, Parameters<RemoteTransport>>(async url =>
    remoteFixture(url.includes('/lessons/') ? 'lesson' : 'deck'),
  );
function nextVersion(item: RemoteItem, invalid = false) {
  const source = JSON.parse(remoteFixture(item.kind));
  source.version++;
  if (invalid) source.provenance.releaseEligible = false;
  const raw = JSON.stringify(source),
    bytes = encodeUtf8(raw);
  return {
    raw,
    item: {
      ...item,
      version: source.version,
      download: {
        ...item.download,
        byteLength: bytes.length,
        sha256: sha256Hex(bytes),
      },
    },
  };
}

describe('explicit official downloads → optional personal study', () => {
  it('downloads verified lesson/deck once, reloads offline, and leaves personal Materials/Vocabulary/FSRS empty', async () => {
    const fetch = network(),
      items = createRemoteItems(db.database, fetch, now);
    await items.download(manifest, lesson, scope, () => {});
    await items.download(manifest, deck, scope, () => {});
    await items.download(manifest, lesson, scope, () => {});
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await items.registry()).toHaveLength(2);
    const reopened = createRemoteItems(
      db.database,
      async () => {
        throw new Error('offline');
      },
      now,
    );
    expect((await reopened.get('lesson', lesson.id))?.definition.title).toBe(
      lesson.title,
    );
    expect((await reopened.get('deck', deck.id))?.definition.title).toBe(
      deck.title,
    );
    expect((await db.database.execute('SELECT * FROM materials')).rows).toEqual(
      [],
    );
    expect(
      (await db.database.execute('SELECT * FROM review_cards')).rows,
    ).toEqual([]);
    const backup = await createSqliteBackupRepository(
      db.database,
    ).readSnapshot();
    expect(JSON.stringify(backup)).not.toContain('remote_learning_items');
  });

  test.each(['hash', 'schema', 'storage', 'cancel', 'space'])(
    'keeps the installed version after %s failure and repairs on explicit retry',
    async failure => {
      const fetch = network();
      let free = Infinity;
      const items = createRemoteItems(
        db.database,
        fetch,
        now,
        async () => free,
      );
      await items.download(manifest, lesson, scope, () => {});
      const next = nextVersion(lesson, failure === 'schema');
      fetch.mockResolvedValue(failure === 'hash' ? next.raw + ' ' : next.raw);
      if (failure === 'space') free = 0;
      if (failure === 'storage')
        await db.database.execute(
          "CREATE TRIGGER fail_item BEFORE INSERT ON remote_learning_items WHEN NEW.version=2 BEGIN SELECT RAISE(ABORT,'storage'); END",
        );
      if (failure === 'cancel')
        fetch.mockImplementationOnce(async () => {
          items.invalidate();
          return next.raw;
        });
      await expect(
        items.download(manifest, next.item, scope, () => {}),
      ).rejects.toThrow();
      expect((await items.get('lesson', lesson.id))?.definition.version).toBe(
        '1',
      );
      if (failure === 'storage')
        await db.database.execute('DROP TRIGGER fail_item');
      free = Infinity;
      const valid = nextVersion(lesson);
      fetch.mockResolvedValue(valid.raw);
      await items.download(manifest, valid.item, scope, () => {});
      expect((await items.get('lesson', lesson.id))?.definition.version).toBe(
        '2',
      );
      expect(
        (await db.database.execute('PRAGMA foreign_key_check')).rows,
      ).toEqual([]);
    },
  );

  it('rejects same-version replacement, skips a downgrade, and fences writes during restore', async () => {
    const fetch = network(),
      items = createRemoteItems(db.database, fetch, now);
    await items.download(manifest, lesson, scope, () => {});
    await expect(
      items.download(
        manifest,
        { ...lesson, download: { ...lesson.download, sha256: '0'.repeat(64) } },
        scope,
        () => {},
      ),
    ).rejects.toThrow('immutableVersionChanged');
    const next = nextVersion(lesson);
    fetch.mockResolvedValue(next.raw);
    const resume = items.suspend();
    await expect(
      items.download(manifest, next.item, scope, () => {}),
    ).rejects.toThrow('canceled');
    resume();
    await items.download(manifest, next.item, scope, () => {});
    await items.download(manifest, lesson, scope, () => {});
    expect(fetch).toHaveBeenCalledTimes(2);
    expect((await items.get('lesson', lesson.id))?.definition.version).toBe(
      '2',
    );
    await db.database.execute(
      "UPDATE remote_learning_items SET snapshot='{}' WHERE kind='lesson' AND source_id=? AND version=2",
      [lesson.id],
    );
    expect(await items.get('lesson', lesson.id)).toBeNull();
    fetch.mockResolvedValue(next.raw);
    await items.download(manifest, next.item, scope, () => {});
    expect((await items.get('lesson', lesson.id))?.definition.version).toBe(
      '2',
    );
  });

  it('official update and removal preserve edited personal content, sense memberships, cards and backup mappings', async () => {
    const fetch = network(),
      items = createRemoteItems(db.database, fetch, now);
    await items.download(manifest, lesson, scope, () => {});
    await items.download(manifest, deck, scope, () => {});
    const l = (await items.get('lesson', lesson.id))!.definition;
    const d = (await items.get('deck', deck.id))!.definition;
    if (!('sourceText' in l) || !('entries' in d)) throw new Error('fixture');
    const lessons = createLessonRepository(db.database, scope, now);
    const materialId = await lessons.open(l);
    await db.database.execute('UPDATE materials SET title=? WHERE id=?', [
      'Personal title',
      materialId,
    ]);
    const imported = await importCatalogDeck(
      db.database,
      scope,
      'vi',
      d.entries,
      now,
      d.id,
      d.title,
      'remote-deck-action-1',
      false,
    );
    expect(imported.kind).toBe('right');
    const backup = createSqliteBackupRepository(db.database),
      before = await backup.readSnapshot();
    const updated = nextVersion(lesson);
    fetch.mockResolvedValue(updated.raw);
    await items.download(manifest, updated.item, scope, () => {});
    expect(await backup.readSnapshot()).toEqual(before);
    expect(await lessons.open({ ...l, version: '2' })).toBe(materialId);
    await items.remove([lesson, deck], scope);
    expect(await items.get('lesson', lesson.id, 1)).not.toBeNull();
    expect(await items.get('deck', deck.id)).not.toBeNull();
    expect(await backup.readSnapshot()).toEqual(before);
    const newDefinition = (await items.get('lesson', lesson.id, 2))!.definition;
    if (!('sourceText' in newDefinition)) throw new Error('fixture');
    const newMaterial = await lessons.open(newDefinition, true);
    expect(newMaterial).not.toBe(materialId);
    expect(await lessons.open(newDefinition, true)).toBe(newMaterial);
    expect(
      (
        await db.database.execute('SELECT title FROM materials WHERE id=?', [
          materialId,
        ])
      ).rows[0].title,
    ).toBe('Personal title');
  });
});
