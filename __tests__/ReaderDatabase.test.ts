/// <reference types="node" />

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { localProfileMigration } from '@/data/datasources/local/sqlite/migrations/001-local-profile';
import { libraryMigration } from '@/data/datasources/local/sqlite/migrations/002-library';
import { themeModeMigration } from '@/data/datasources/local/sqlite/migrations/003-theme-mode';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createLocalApp } from '@/di/local-app';
import {
  isExactSelection,
  readerWords,
} from '@/domain/use-cases/reader/selection';

import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-02T03:00:00.000Z');
type Database = ReturnType<typeof openTestDatabase>['database'];

function value<T>(result: ResultState<T, unknown>): T {
  if (result.kind === 'left') {
    throw result.error;
  }
  return result.value;
}

async function start(database: Database) {
  const app = createLocalApp(async () => database, now);
  const workspace = value(await app.initialize());
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  return { app, scope, reader: app.reader(scope), library: app.library(scope) };
}

test('lấy đúng lần xuất hiện thứ hai, giữ Unicode và từ chối cắt đôi surrogate', () => {
  const source = '🙂 café cafe\u0301 café.';
  const [first, combining, last] = readerWords(source);
  expect(first).toEqual({ text: 'café', start: 3, end: 7 });
  expect(last).toEqual({ text: 'café', start: 14, end: 18 });
  expect(source.slice(combining.start, combining.end)).toBe('cafe\u0301');
  expect(isExactSelection(source, last)).toBe(true);
  expect(isExactSelection(source, { start: 0, end: 1, text: source[0] })).toBe(
    false,
  );
  expect(isExactSelection(source, { ...last, text: 'wrong' })).toBe(false);
});

test('lưu vị trí, cỡ chữ, sửa ghi chú và soft delete sau khi mở lại SQLite', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-reader-'));
  const path = join(directory, 'gstudy.sqlite');
  let connection = openTestDatabase(path);
  try {
    const { reader, library } = await start(connection.database);
    const material = value(
      await library.save(
        { title: 'Read', sourceText: 'First. 🙂 Go go.', tags: [] },
        null,
      ),
    );
    const initial = value(await reader.read(material.id));
    expect(initial.readingFontSize).toBe(18);
    expect(initial.readingLineSpacing).toBe('standard');
    const [first, second] = initial.segments;
    expect(initial.currentSegmentId).toBe(first.id);
    const location = {
      materialId: material.id,
      contentVersion: material.contentVersion,
      segmentId: second.id,
    };
    value(await reader.setProgress(location));
    value(await reader.setReadingFontSize(22));
    const [, repeated] = readerWords(second.text);
    expect(repeated.start).toBe(6);
    const note = value(
      await reader.addAnnotation({
        ...location,
        ...repeated,
        kind: 'note',
        note: ' original ',
      }),
    );
    expect(note.note).toBe('original');
    const updated = value(await reader.updateAnnotation(note, 'new text'));
    expect(updated).toMatchObject({
      ...repeated,
      kind: 'note',
      note: 'new text',
      revision: 2,
    });

    connection.close();
    connection = openTestDatabase(path);
    const reopened = (await start(connection.database)).reader;
    expect(value(await reopened.read(material.id))).toMatchObject({
      readingFontSize: 22,
      currentSegmentId: second.id,
      annotations: [updated],
    });
    expect(
      await reopened.updateAnnotation(note, 'stale revision'),
    ).toMatchObject({ kind: 'left', error: { code: 'conflict' } });
    value(await reopened.deleteAnnotation(updated));
    expect(value(await reopened.read(material.id)).annotations).toEqual([]);
    expect(
      (
        await connection.database.execute(
          'SELECT deleted_at, revision FROM annotations WHERE id = ?',
          [note.id],
        )
      ).rows,
    ).toEqual([{ deleted_at: now().toISOString(), revision: 3 }]);
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('version cũ và tài liệu lưu trữ chặn ghi, giữ chú thích lịch sử và cô lập hồ sơ', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { app, scope, library, reader } = await start(database);
    const material = value(
      await library.save(
        { title: 'Read', sourceText: 'Go go. Next.', tags: [] },
        null,
      ),
    );
    const other = app.reader({ ...scope, languageProfileId: 'other' });
    expect(await other.read(material.id)).toMatchObject({
      kind: 'left',
      error: { code: 'notFound' },
    });
    const initial = value(await reader.read(material.id));
    const second = initial.segments[1];
    const location = {
      materialId: material.id,
      contentVersion: 1,
      segmentId: second.id,
    };
    expect(await other.setProgress(location)).toMatchObject({
      kind: 'left',
      error: { code: 'notFound' },
    });
    const selection = { start: 0, end: second.text.length, text: second.text };
    expect(
      await reader.addAnnotation({
        ...location,
        ...selection,
        text: 'mismatch',
        note: null,
        kind: 'highlight',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'invalidSelection' } });
    expect(
      await reader.addAnnotation({
        ...location,
        ...selection,
        note: ' ',
        kind: 'note',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'noteRequired' } });
    const highlight = value(
      await reader.addAnnotation({
        ...location,
        ...selection,
        note: null,
        kind: 'highlight',
      }),
    );
    value(await reader.setProgress(location));
    const changed = value(
      await library.save(
        { ...material, sourceText: 'Fresh version.' },
        material,
        true,
      ),
    );
    expect(await reader.updateAnnotation(highlight, 'old')).toMatchObject({
      kind: 'left',
      error: { code: 'stale' },
    });
    expect(await reader.deleteAnnotation(highlight)).toMatchObject({
      kind: 'left',
      error: { code: 'stale' },
    });
    expect(await reader.setProgress(location)).toMatchObject({
      kind: 'left',
      error: { code: 'stale' },
    });
    expect(
      await reader.addAnnotation({
        ...location,
        ...selection,
        note: null,
        kind: 'highlight',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'stale' } });
    const latest = value(await reader.read(material.id));
    expect(latest).toMatchObject({
      contentVersion: 2,
      currentSegmentId: latest.segments[0].id,
      annotations: [],
    });
    expect(
      (
        await database.execute(
          'SELECT id, selected_text, deleted_at FROM annotations',
        )
      ).rows,
    ).toEqual([
      { id: highlight.id, selected_text: selection.text, deleted_at: null },
    ]);
    value(await library.setArchived(changed, true));
    expect(await reader.read(material.id)).toMatchObject({
      kind: 'left',
      error: { code: 'archived' },
    });
    expect(
      await reader.setProgress({
        ...location,
        contentVersion: 2,
        segmentId: latest.segments[0].id,
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'archived' } });
  } finally {
    close();
  }
});

test('migration 4 rollback khi không tạo được bảng và giữ cấu hình cũ khi thử lại', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.transaction(async transaction => {
      for (const statement of [
        ...localProfileMigration,
        ...libraryMigration,
        ...themeModeMigration,
      ]) {
        await transaction.execute(statement);
      }
      await transaction.execute('PRAGMA user_version = 3');
      await transaction.execute('CREATE TABLE annotations (legacy TEXT)');
    });
    const profileRepository = createSqliteLocalProfileRepository(database, now);
    const workspace = value(await profileRepository.initialize());
    value(await profileRepository.setThemeMode(workspace.settings, 'dark'));
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 3 },
    ]);
    expect(
      (await database.execute('PRAGMA table_info(app_settings)')).rows.map(
        row => row.name,
      ),
    ).not.toContain('reading_font_size');
    await database.execute('DROP TABLE annotations');
    await migrateLocalDatabase(database);
    expect(value(await profileRepository.initialize()).settings).toMatchObject({
      id: workspace.settings.id,
      themeMode: 'dark',
      revision: workspace.settings.revision + 1,
    });
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 11 },
    ]);
    expect(
      (await database.execute('PRAGMA table_info(app_settings)')).rows,
    ).toContainEqual(
      expect.objectContaining({ name: 'reading_font_size', dflt_value: '18' }),
    );
  } finally {
    close();
  }
});
