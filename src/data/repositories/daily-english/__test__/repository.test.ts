import { validateBackupEntries } from '@/domain/use-cases/backup/validation';
import {
  backupFormatVersion,
  currentSchemaVersion,
} from '@/domain/entities/backup/backup';
import fs from 'node:fs';
import path from 'node:path';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { createDailyEnglish } from '@/domain/daily-english/service';
import { parseDailyPack } from '@/domain/daily-english/content';
import { validDailyBackup } from '@/domain/daily-english/backup';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import descriptor from '../../../../../test-utils/fixtures/remote-updates/daily-descriptor.json';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { createDailyRepository } from '../repository';
const raw = fs.readFileSync(
  path.join(
    __dirname,
    '../../../../../test-utils/fixtures/remote-updates/daily-content.json',
  ),
  'utf8',
);
const d = { ...descriptor, schemaVersion: 1 as const };
let db: ReturnType<typeof openTestDatabase>, scope: MaterialScope, date: Date;
const now = () => date;
beforeEach(async () => {
  date = new Date(2026, 11, 9, 12);
  db = openTestDatabase();
  await migrateLocalDatabase(db.database);
  const result = await createSqliteLocalProfileRepository(
    db.database,
    now,
  ).initialize();
  if (result.kind === 'left') throw result.error;
  scope = {
    ownerId: result.value.profile.id,
    languageProfileId: result.value.languageProfile.id,
  };
});
afterEach(() => db.close());
const network = () =>
  jest.fn<ReturnType<RemoteTransport>, Parameters<RemoteTransport>>(
    async () => raw,
  );
function version2() {
  const pack = JSON.parse(raw);
  pack.version = 2;
  pack.items[0].text = 'A new day brings another useful phrase.';
  const next = JSON.stringify(pack),
    hash = sha256Hex(encodeUtf8(next));
  return {
    raw: next,
    descriptor: {
      ...d,
      version: 2,
      sha256: hash,
      byteLength: encodeUtf8(next).length,
      path: `daily-content/en-vi/v2-${hash}.json`,
    },
  };
}
test('offline snapshot survives restart, level change and pack refresh; preferences persist; no study/FSRS mutations', async () => {
  const repository = createDailyRepository(db.database),
    fetch = network(),
    service = createDailyEnglish(repository, parseDailyPack(raw), fetch, now);
  const first = await service.read(scope, 'A2');
  expect(fetch).not.toHaveBeenCalled();
  await service.refresh(scope, d);
  await service.refresh(scope, d);
  expect(fetch).toHaveBeenCalledTimes(1);
  const v2 = version2();
  fetch.mockResolvedValueOnce(v2.raw);
  await service.refresh(scope, v2.descriptor, true);
  const reopened = createDailyEnglish(
    repository,
    parseDailyPack(raw),
    fetch,
    now,
  );
  expect((await reopened.read(scope, 'C1')).snapshot).toEqual(first.snapshot);
  await reopened.setPreferences(scope, {
    showTranslation: false,
    enabled: false,
  });
  expect((await reopened.read(scope, null)).snapshot).toEqual(first.snapshot);
  await reopened.setPreferences(scope, { enabled: true });
  expect((await reopened.read(scope, null)).snapshot).toEqual(first.snapshot);
  expect((await reopened.read(scope, null)).preferences.showTranslation).toBe(
    false,
  );
  date = new Date(2026, 11, 10, 0);
  expect((await reopened.read(scope, 'C1')).snapshot?.localDate).toBe(
    '2026-12-10',
  );
  date = new Date(2026, 11, 9, 23);
  expect((await reopened.read(scope, null)).snapshot).toEqual(first.snapshot);
  for (const table of [
    'materials',
    'vocabulary',
    'review_cards',
    'review_logs',
    'study_segments',
  ])
    expect(
      (await db.database.execute(`SELECT COUNT(*) n FROM ${table}`)).rows[0].n,
    ).toBe(0);
});
test('automatic and manual triggers share a flight; hash/oversize/version/commit errors keep old cache and snapshot', async () => {
  const repo = createDailyRepository(db.database),
    fetch = network(),
    service = createDailyEnglish(repo, parseDailyPack(raw), fetch, now);
  await service.refresh(scope, d);
  const before = await service.read(scope, 'A2');
  const v2 = version2();
  fetch.mockResolvedValueOnce(v2.raw + ' ');
  await expect(service.refresh(scope, v2.descriptor, true)).rejects.toThrow();
  expect((await repo.cached())?.pack.version).toBe(1);
  expect((await service.read(scope, 'B1')).snapshot).toEqual(before.snapshot);
  fetch.mockResolvedValueOnce(' '.repeat(2 * 1024 * 1024 + 1));
  await expect(service.refresh(scope, v2.descriptor, true)).rejects.toThrow();
  await expect(
    service.refresh(scope, { ...d, sha256: 'a'.repeat(64) }, true),
  ).rejects.toThrow('dailyVersionConflict');
  let finish!: (value: string) => void;
  fetch.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const a = service.refresh(scope, v2.descriptor, true),
    b = service.refresh(scope, v2.descriptor, true);
  expect(a).toBe(b);
  await new Promise(resolve => setImmediate(resolve));
  finish(v2.raw);
  await a;
  expect((await repo.cached())?.pack.version).toBe(2);
  await service.refresh(scope, d);
  expect((await repo.cached())?.pack.version).toBe(2);
});
test('restore fence cancels late download and never starts network on resume; inactive profile cannot write', async () => {
  const repo = createDailyRepository(db.database),
    fetch = network(),
    service = createDailyEnglish(repo, parseDailyPack(raw), fetch, now);
  let finish!: (value: string) => void;
  fetch.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const pending = service.refresh(scope, d);
  await new Promise(resolve => setImmediate(resolve));
  const resume = service.suspend();
  finish(raw);
  await pending;
  expect(await repo.cached()).toBeNull();
  resume();
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(
    repo.install(
      raw,
      d,
      { ...scope, languageProfileId: 'another' },
      () => true,
    ),
  ).rejects.toThrow('inactiveProfile');
  await expect(repo.install(raw, d, scope, () => false)).rejects.toThrow(
    'canceled',
  );
  expect(await repo.cached()).toBeNull();
});
test('F08 round-trip preserves dated snapshots/preferences; validates tamper and omits official cache', async () => {
  const repo = createDailyRepository(db.database),
    service = createDailyEnglish(repo, parseDailyPack(raw), network(), now);
  const before = await service.read(scope, 'A2');
  await service.setPreferences(scope, { showTranslation: false });
  await service.refresh(scope, d);
  const backup = createSqliteBackupRepository(db.database),
    snapshot = await backup.readSnapshot();
  if (snapshot.kind === 'left') throw snapshot.error;
  const dataBytes = encodeUtf8(JSON.stringify(snapshot.value));
  const archive = validateBackupEntries([
    { path: 'data.json', bytes: dataBytes },
    {
      path: 'manifest.json',
      bytes: encodeUtf8(
        JSON.stringify({
          formatVersion: backupFormatVersion,
          schemaVersion: currentSchemaVersion,
          ownerId: scope.ownerId,
          exportedAt: now().toISOString(),
          checksums: { 'data.json': sha256Hex(dataBytes) },
        }),
      ),
    },
  ]);
  expect(archive.kind).toBe('right');
  if (archive.kind === 'right')
    expect(archive.value.data.dailyEnglishSnapshots).toEqual(
      snapshot.value.dailyEnglishSnapshots,
    );
  expect(snapshot.value.dailyEnglishSnapshots).toHaveLength(1);
  expect('dailyEnglishCache' in snapshot.value).toBe(false);
  const arrays = {
    languageProfiles: snapshot.value.languageProfiles,
    dailyEnglishPreferences: snapshot.value.dailyEnglishPreferences!,
    dailyEnglishSnapshots: snapshot.value.dailyEnglishSnapshots!,
  };
  expect(validDailyBackup(arrays)).toBe(true);
  expect(
    validDailyBackup({
      ...arrays,
      dailyEnglishSnapshots: [
        { ...arrays.dailyEnglishSnapshots[0], local_date: '2026-02-30' },
      ],
    }),
  ).toBe(false);
  expect((await backup.restoreSnapshot(snapshot.value)).kind).toBe('right');
  expect((await service.read(scope, 'C1')).snapshot).toEqual(before.snapshot);
  expect((await service.read(scope, null)).preferences.showTranslation).toBe(
    false,
  );
});
