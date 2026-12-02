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
import { translationMigration } from '@/data/datasources/local/sqlite/migrations/007-translation';
import { readingLineSpacingMigration } from '@/data/datasources/local/sqlite/migrations/008-reading-line-spacing';
import { referenceAudioMigration } from '@/data/datasources/local/sqlite/migrations/009-reference-audio';
import { dictationMigration } from '@/data/datasources/local/sqlite/migrations/010-dictation';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createLocalApp } from '@/di/local-app';
import { recordingFailure } from '@/domain/entities/recording/recording';
import type {
  RecordingAsset,
  RecordingResult,
} from '@/domain/entities/recording/recording';
import type { RecordingDevice } from '@/domain/services/recording-ports';

import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

function fixture(index: number): RecordingAsset {
  return {
    fileId: `00000000-0000-4000-8000-00000000000${index}`,
    checksum: 'a'.repeat(64),
    byteLength: 4096,
    durationMs: 1300,
  };
}

function makeDevice() {
  const stored = new Set<string>();
  const requestPermission = jest
    .fn<Promise<RecordingResult<void>>, []>()
    .mockResolvedValue({ kind: 'right', value: undefined });
  const start = jest
    .fn<Promise<RecordingResult<void>>, [string]>()
    .mockResolvedValue({ kind: 'right', value: undefined });
  let take = fixture(1);
  const device: RecordingDevice = {
    requestPermission,
    start,
    state: async () => ({
      kind: 'right',
      value: { durationMs: 1300, finished: false },
    }),
    async finish() {
      stored.add(take.fileId);
      return { kind: 'right', value: take };
    },
    cancel: async () => {},
    matches: async file => ({ kind: 'right', value: stored.has(file.fileId) }),
    remove: async id => {
      stored.delete(id);
      return { kind: 'right', value: undefined };
    },
  };
  return {
    device,
    stored,
    start,
    requestPermission,
    take: (index: number) => {
      take = fixture(index);
    },
  };
}

async function runtime(
  database: ReturnType<typeof openTestDatabase>['database'],
  device: RecordingDevice,
) {
  const app = createLocalApp(
    async () => database,
    () => new Date('2026-12-02T10:00:00Z'),
  );
  const { profile, languageProfile } = value(await app.initialize());
  const scope = { ownerId: profile.id, languageProfileId: languageProfile.id };
  return {
    app,
    scope,
    reader: app.reader(scope),
    library: app.library(scope),
    recording: app.recording(scope, device),
  };
}

test('không bật recorder khi mic bị từ chối hoặc luồng đã bị hủy', async () => {
  const fixtureDevice = makeDevice();
  const connection = openTestDatabase();
  try {
    const { recording } = await runtime(
      connection.database,
      fixtureDevice.device,
    );
    fixtureDevice.requestPermission.mockResolvedValueOnce(
      recordingFailure('denied'),
    );
    const controller = new AbortController();
    expect(await recording.start('session', controller.signal)).toMatchObject({
      error: { code: 'denied' },
    });
    fixtureDevice.requestPermission.mockImplementationOnce(async () => {
      controller.abort();
      return { kind: 'right', value: undefined };
    });
    expect(await recording.start('session', controller.signal)).toMatchObject({
      error: { code: 'cancelled' },
    });
    expect(fixtureDevice.start).not.toHaveBeenCalled();
  } finally {
    connection.close();
  }
});

test('lưu bản nháp và mở lại, rollback giữ bản cũ, chỉ dọn tệp khi thay thành công', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gstudy-recording-'));
  const path = join(dir, 'app.sqlite');
  let connection = openTestDatabase(path);
  const capture = makeDevice();
  try {
    const first = await runtime(connection.database, capture.device);
    const material = value(
      await first.library.save(
        { title: 'Speaking', tags: [], sourceText: 'Good morning.' },
        null,
      ),
    );
    const [segment] = value(await first.reader.read(material.id)).segments;
    const location = {
      materialId: material.id,
      segmentId: segment.id,
      contentVersion: 1,
    };
    const signal = new AbortController().signal;
    expect(value(await first.recording.read(location))).toBeNull();
    expect(
      value(await first.recording.finish(location, 'first', null, signal))
        .asset,
    ).toEqual(fixture(1));
    connection.close();
    connection = openTestDatabase(path);
    const next = await runtime(connection.database, capture.device);
    expect(value(await next.recording.read(location))).toEqual({
      asset: fixture(1),
      available: true,
      mode: 'readAloud',
    });

    capture.take(2);
    await connection.database
      .execute(`CREATE TRIGGER fail_draft BEFORE UPDATE ON recording_drafts
      BEGIN SELECT RAISE(ABORT, 'fixture'); END`);
    expect(
      await next.recording.finish(
        location,
        'second',
        fixture(1).fileId,
        signal,
      ),
    ).toMatchObject({ error: { code: 'storage' } });
    expect([...capture.stored]).toEqual([fixture(1).fileId]);
    expect(value(await next.recording.read(location))?.asset).toEqual(
      fixture(1),
    );
    await connection.database.execute('DROP TRIGGER fail_draft');

    expect(
      await next.recording.finish(location, 'second', null, signal),
    ).toMatchObject({ error: { code: 'conflict' } });
    expect([...capture.stored]).toEqual([fixture(1).fileId]);
    expect(
      value(
        await next.recording.finish(
          location,
          'second',
          fixture(1).fileId,
          signal,
        ),
      ).asset,
    ).toEqual(fixture(2));
    expect([...capture.stored]).toEqual([fixture(2).fileId]);
    expect(
      (
        await connection.database.execute(
          'SELECT kind, mime_type, cache_key FROM audio_assets',
        )
      ).rows,
    ).toEqual([{ kind: 'recording', mime_type: 'audio/mp4', cache_key: null }]);
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
    capture.stored.clear();
    expect(value(await next.recording.read(location))).toEqual({
      asset: fixture(2),
      available: false,
      mode: 'readAloud',
    });
  } finally {
    connection.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('migration 11 giữ metadata audio mẫu của schema 10 và rollback khi xung đột', async () => {
  const { database, close } = openTestDatabase();
  const now = () => new Date('2026-12-02T10:00:00Z');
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
        ...translationMigration,
        ...readingLineSpacingMigration,
        ...referenceAudioMigration,
        ...dictationMigration,
      ])
        await tx.execute(statement);
      await tx.execute('PRAGMA user_version = 10');
    });
    const workspace = value(
      await createSqliteLocalProfileRepository(database, now).initialize(),
    );
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = createLibrary(
      createSqliteMaterialRepository(database, scope, now),
      englishLanguageProcessor,
    );
    const material = value(
      await library.save(
        { title: 'Example', tags: [], sourceText: 'Hello.' },
        null,
      ),
    );
    const {
      rows: [segment],
    } = await database.execute(
      'SELECT id FROM segments WHERE material_id = ?',
      [material.id],
    );
    if (typeof segment?.id !== 'string')
      throw new Error('Missing legacy segment.');
    const stamp = now().toISOString();
    await database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
        relative_path, byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model,
        checksum, created_at, updated_at)
       VALUES (?, ?, ?, ?, 1, 'reference', 'audio/wav', ?, 48044, 1000, 'ready', ?, ?,
        'en-US', 'Kore', 'test', ?, ?, ?)`,
      [
        fixture(1).fileId,
        scope.ownerId,
        material.id,
        segment.id,
        'reference-audio/fixture.wav',
        'a'.repeat(64),
        'b'.repeat(64),
        'c'.repeat(64),
        stamp,
        stamp,
      ],
    );
    const before = (await database.execute('SELECT * FROM audio_assets')).rows;
    await database.execute('CREATE TABLE recording_drafts (legacy TEXT)');
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 10 },
    ]);
    expect((await database.execute('SELECT * FROM audio_assets')).rows).toEqual(
      before,
    );
    await database.execute('DROP TABLE recording_drafts');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 14 },
    ]);
    expect((await database.execute('SELECT * FROM audio_assets')).rows).toEqual(
      before,
    );
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    close();
  }
});
