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
    ).toEqual([{ user_version: 20 }]);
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

test('switch profile atomically keeps unsupported and foreign profiles unchanged', async () => {
  const { database, close } = openTestDatabase();
  try {
    await migrateLocalDatabase(database);
    const repo = createSqliteLocalProfileRepository(database, now);
    const initial = await repo.initialize();
    if (initial.kind !== 'right') throw initial.error.cause;
    const owner = initial.value.profile.id;
    const insert = async (target: string, explanation: string) =>
      (
        await database.execute(
          `INSERT INTO language_profiles (owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [
            owner,
            now().toISOString(),
            now().toISOString(),
            target,
            explanation,
            'en-US',
            20,
          ],
        )
      ).rows[0].id as string;
    const english = await insert('en', 'fr');
    const unsupported = await insert('zh', 'vi');
    expect((await repo.switchLanguageProfile(owner, english)).kind).toBe(
      'right',
    );
    const edited = await repo.updateLearningPreferences(
      { id: initial.value.languageProfile.id, ownerId: owner },
      { dailyReviewGoal: 42, preferredVoice: null },
    );
    expect(edited).toMatchObject({
      kind: 'right',
      value: { id: initial.value.languageProfile.id, dailyReviewGoal: 42 },
    });
    expect(await repo.initialize()).toMatchObject({
      kind: 'right',
      value: { languageProfile: { id: english } },
    });
    expect((await repo.switchLanguageProfile(owner, unsupported)).kind).toBe(
      'left',
    );
    expect((await repo.switchLanguageProfile('foreign', english)).kind).toBe(
      'left',
    );
    expect(await repo.initialize()).toMatchObject({
      kind: 'right',
      value: { languageProfile: { id: english } },
    });
    expect(
      (
        await database.execute(
          'SELECT id FROM language_profiles WHERE id = ?',
          [unsupported],
        )
      ).rows,
    ).toHaveLength(1);
    expect(
      await repo.setLanguageProfileArchived(owner, english, true),
    ).toMatchObject({
      kind: 'right',
      value: { languageProfile: { id: initial.value.languageProfile.id } },
    });
    expect(await repo.switchLanguageProfile(owner, english)).toMatchObject({
      kind: 'left',
    });
    expect(
      await repo.setLanguageProfileArchived(
        owner,
        initial.value.languageProfile.id,
        true,
      ),
    ).toMatchObject({ kind: 'left' });
    expect(await repo.initialize()).toMatchObject({
      kind: 'right',
      value: { languageProfile: { id: initial.value.languageProfile.id } },
    });
    expect(
      await repo.setLanguageProfileArchived(owner, english, false),
    ).toMatchObject({ kind: 'right' });
    expect(await repo.listLanguageProfiles(owner)).toEqual(
      expect.objectContaining({
        kind: 'right',
        value: expect.arrayContaining([
          expect.objectContaining({ id: english, archived: false }),
        ]),
      }),
    );
    await database.execute(
      'UPDATE language_profiles SET archived = 1 WHERE id = ?',
      [initial.value.languageProfile.id],
    );
    expect(await repo.initialize()).toMatchObject({
      kind: 'right',
      value: { languageProfile: { id: english } },
    });
    expect(
      (
        await database.execute(
          'SELECT archived FROM language_profiles WHERE id = ?',
          [initial.value.languageProfile.id],
        )
      ).rows,
    ).toEqual([{ archived: 1 }]);
  } finally {
    close();
  }
});

test('keeps setup drafts per profile and commits only the selected profile', async () => {
  const { database, close } = openTestDatabase();
  try {
    await migrateLocalDatabase(database);
    const repo = createSqliteLocalProfileRepository(database, now);
    const initial = await repo.initialize();
    if (initial.kind !== 'right') throw initial.error.cause;
    const owner = initial.value.profile.id;
    const first = initial.value.languageProfile.id;
    await database.execute(
      `INSERT INTO language_profiles (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'second',
        owner,
        now().toISOString(),
        now().toISOString(),
        'en',
        'fr',
        'en-US',
        20,
      ],
    );
    const a = {
      version: 1 as const,
      profileId: first,
      step: 2 as const,
      preferences: {
        goals: ['work' as const],
        level: 'basic' as const,
        dailyStudyMinutes: 10 as const,
      },
    };
    const b = {
      version: 1 as const,
      profileId: 'second',
      step: 3 as const,
      preferences: {
        goals: ['travel' as const],
        level: 'advanced' as const,
        dailyStudyMinutes: null,
      },
    };
    expect((await repo.saveLearningSetupDraft(owner, a)).kind).toBe('right');
    expect((await repo.switchLanguageProfile(owner, 'second')).kind).toBe(
      'right',
    );
    expect((await repo.saveLearningSetupDraft(owner, b)).kind).toBe('right');
    expect((await repo.completeLearningSetup(owner, b)).kind).toBe('right');
    expect((await repo.switchLanguageProfile(owner, first)).kind).toBe('right');
    expect(await repo.readLearningSetupDraft(owner, first)).toEqual({
      kind: 'right',
      value: a,
    });
    expect(await repo.readLearningSetup(owner, 'second')).toEqual({
      kind: 'right',
      value: b.preferences,
    });
  } finally {
    close();
  }
});

test('fresh setup survives reopening while upgraded workspaces remain complete', async () => {
  const { database, close } = openTestDatabase();
  try {
    const marker = { exists: async () => false, ensure: async () => {} };
    const app = createLocalApp(async () => database, now, true, marker);
    const first = await app.initialize();
    if (first.kind !== 'right') throw first.error.cause;
    expect(first.value.settings.onboardingCompleted).toBe(false);
    const draft = {
      version: 1 as const,
      profileId: first.value.languageProfile.id,
      step: 2 as const,
      preferences: {
        goals: ['work' as const],
        level: 'basic' as const,
        dailyStudyMinutes: 10 as const,
      },
    };
    expect(
      (await app.saveLearningSetupDraft(first.value.profile.id, draft)).kind,
    ).toBe('right');
    const reopened = createLocalApp(async () => database, now, true, marker);
    expect(await reopened.initialize()).toMatchObject({
      kind: 'right',
      value: { settings: { onboardingCompleted: false } },
    });
    expect(
      await reopened.readLearningSetupDraft(
        first.value.profile.id,
        draft.profileId,
      ),
    ).toEqual({ kind: 'right', value: draft });
    expect(
      (await reopened.completeLearningSetup(first.value.profile.id, draft))
        .kind,
    ).toBe('right');
    expect(await reopened.initialize()).toMatchObject({
      kind: 'right',
      value: { settings: { onboardingCompleted: true } },
    });
  } finally {
    close();
  }
});

test('an unreadable installation marker never forces setup from an empty database', async () => {
  const { database, close } = openTestDatabase();
  try {
    const app = createLocalApp(async () => database, now, true, {
      exists: async () => { throw new Error('marker unavailable'); },
      ensure: async () => {},
    });
    expect(await app.initialize()).toMatchObject({ kind: 'right', value: { settings: { onboardingCompleted: true } } });
  } finally { close(); }
});

test('corrupt setup drafts require confirmation before discard', async () => {
  const { database, close } = openTestDatabase();
  try {
    await migrateLocalDatabase(database);
    const repo = createSqliteLocalProfileRepository(database, now);
    const initial = await repo.initialize();
    if (initial.kind !== 'right') throw initial.error.cause;
    const owner = initial.value.profile.id;
    const profile = initial.value.languageProfile.id;
    await database.execute('UPDATE app_settings SET onboarding_draft = ? WHERE owner_id = ?', ['{broken', owner]);
    expect((await repo.readLearningSetupDraft(owner, profile)).kind).toBe('left');
    expect((await repo.discardLearningSetupDraft(owner, profile, false)).kind).toBe('left');
    expect((await database.execute('SELECT onboarding_draft FROM app_settings')).rows[0].onboarding_draft).toBe('{broken');
    expect((await repo.discardLearningSetupDraft(owner, profile, true)).kind).toBe('right');
    expect(await repo.readLearningSetupDraft(owner, profile)).toEqual({ kind: 'right', value: null });
  } finally { close(); }
});
