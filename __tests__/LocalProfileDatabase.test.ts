/// <reference types="node" />

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { localProfileMigration } from '@/data/datasources/local/sqlite/migrations/001-local-profile';
import { libraryMigration } from '@/data/datasources/local/sqlite/migrations/002-library';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createLocalApp } from '@/di/local-app';

import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-02T02:00:00.000Z');

test('khởi tạo nguyên tử, gộp lần mở đồng thời và đọc lại đúng hồ sơ sau khi đóng DB', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-local-profile-'));
  const path = join(directory, 'gstudy.sqlite');
  let connection = openTestDatabase(path);
  try {
    const openDatabase = jest.fn(async () => connection.database);
    const app = createLocalApp(openDatabase, now);
    const firstStartup = app.initialize();
    expect(app.initialize()).toBe(firstStartup);
    const result = await firstStartup;
    expect(openDatabase).toHaveBeenCalledTimes(1);
    expect(result.kind).toBe('right');
    if (result.kind !== 'right') {
      throw result.error.cause;
    }
    const { profile, languageProfile, settings } = result.value;
    expect(profile.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(profile.createdAt).toBe(now().toISOString());
    expect(languageProfile).toMatchObject({
      ownerId: profile.id,
      locale: 'en-US',
      targetLanguage: 'en',
      explanationLanguage: 'vi',
      dailyReviewGoal: 20,
      revision: 1,
    });
    expect(settings).toMatchObject({
      ownerId: profile.id,
      activeLanguageProfileId: languageProfile.id,
      uiLocale: 'vi',
      themeMode: 'system',
      aiEnabled: false,
      providerConfigId: null,
    });
    expect(
      (await connection.database.execute('PRAGMA user_version')).rows,
    ).toEqual([{ user_version: 35 }]);
    expect(
      (await connection.database.execute('PRAGMA journal_mode')).rows,
    ).toEqual([{ journal_mode: 'wal' }]);
    expect(
      (await connection.database.execute('PRAGMA foreign_keys')).rows,
    ).toEqual([{ foreign_keys: 1 }]);
    await connection.database.execute(
      'UPDATE language_profiles SET daily_review_goal = ?, revision = revision + 1 WHERE id = ?',
      [42, languageProfile.id],
    );

    expect(
      await app.setThemeMode({ ...settings, ownerId: 'other' }, 'dark'),
    ).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    expect(await app.setThemeMode(settings, 'dark')).toMatchObject({
      kind: 'right',
    });
    connection.close();
    connection = openTestDatabase(path);
    const reopened = createLocalApp(
      async () => connection.database,
      () => new Date('2026-12-03T02:00:00.000Z'),
    );
    expect(await reopened.initialize()).toEqual({
      ...result,
      value: {
        ...result.value,
        settings: {
          ...settings,
          themeMode: 'dark',
          revision: settings.revision + 1,
        },
        languageProfile: {
          ...languageProfile,
          dailyReviewGoal: 42,
          revision: 2,
        },
      },
    });
  } finally {
    connection.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

test('rollback migration khi gặp bảng cùng tên và giữ dữ liệu đã có', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.execute('CREATE TABLE app_settings (legacy_value TEXT)');
    await database.execute('INSERT INTO app_settings VALUES (?)', ['keep']);
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 0 },
    ]);
    expect(
      (
        await database.execute(
          "SELECT name FROM sqlite_master WHERE name IN ('local_profiles', 'language_profiles')",
        )
      ).rows,
    ).toEqual([]);
    expect(
      (await database.execute('SELECT legacy_value FROM app_settings')).rows,
    ).toEqual([{ legacy_value: 'keep' }]);
  } finally {
    close();
  }
});

test('rollback cả hồ sơ khi seed lỗi và khởi tạo lại được sau khi lỗi biến mất', async () => {
  const { database, close } = openTestDatabase();
  try {
    await migrateLocalDatabase(database);
    await database.execute(
      "CREATE TRIGGER fail_seed BEFORE INSERT ON app_settings BEGIN SELECT RAISE(ABORT, 'failure'); END",
    );
    const repository = createSqliteLocalProfileRepository(database, now);
    const failed = await repository.initialize();
    expect(failed).toMatchObject({ kind: 'left', error: { code: 'storage' } });
    expect(
      (await database.execute('SELECT COUNT(*) AS count FROM local_profiles'))
        .rows,
    ).toEqual([{ count: 0 }]);
    expect(
      (
        await database.execute(
          'SELECT COUNT(*) AS count FROM language_profiles',
        )
      ).rows,
    ).toEqual([{ count: 0 }]);
    await database.execute('DROP TRIGGER fail_seed');
    expect(await repository.initialize()).toMatchObject({ kind: 'right' });
    await expect(
      database.execute(
        "UPDATE app_settings SET active_language_profile_id = 'missing'",
      ),
    ).rejects.toThrow();
  } finally {
    close();
  }
});

test('từ chối schema mới hơn mà không sửa dữ liệu hay hạ phiên bản', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.execute('PRAGMA user_version = 18');
    const app = createLocalApp(async () => database, now);
    expect(await app.initialize()).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 18 },
    ]);
  } finally {
    close();
  }
});

test('migration phiên bản 2 thêm chế độ hệ thống và giữ dữ liệu người dùng', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.transaction(async transaction => {
      for (const sql of [...localProfileMigration, ...libraryMigration]) {
        await transaction.execute(sql);
      }
      await transaction.execute(
        "INSERT INTO local_profiles (id, created_at) VALUES ('owner', 'created')",
      );
      await transaction.execute(
        `INSERT INTO language_profiles
           (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
         VALUES ('language', 'owner', 'created', 'updated', 'en', 'vi', 'en-US', 52)`,
      );
      await transaction.execute(
        `INSERT INTO app_settings
           (id, owner_id, created_at, updated_at, active_language_profile_id, ai_enabled, ui_locale, revision)
         VALUES ('settings', 'owner', 'created', 'updated', 'language', 0, 'en', 7)`,
      );
      await transaction.execute('PRAGMA user_version = 2');
    });
    const app = createLocalApp(async () => database, now);
    expect(await app.initialize()).toMatchObject({
      kind: 'right',
      value: {
        languageProfile: { id: 'language', dailyReviewGoal: 52 },
        settings: {
          id: 'settings',
          ownerId: 'owner',
          uiLocale: 'en',
          themeMode: 'system',
          revision: 7,
        },
      },
    });
    await expect(
      database.execute("UPDATE app_settings SET theme_mode = 'invalid'"),
    ).rejects.toThrow();
  } finally {
    close();
  }
});
