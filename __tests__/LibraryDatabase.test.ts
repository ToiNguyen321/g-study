/// <reference types="node" />

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { localProfileMigration } from '@/data/datasources/local/sqlite/migrations/001-local-profile';
import { createLocalApp } from '@/di/local-app';

import { openTestDatabase } from '../test-utils/open-test-database';

const now = () => new Date('2026-12-02T02:01:00.000Z');
const draft = {
  title: 'Từ vựng',
  sourceText: '  Dr. Smith paid 3.14.\n🙂 Hello!  ',
  tags: [' Ngữ pháp ', 'NGỮ PHÁP'],
};

function value<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') {
    throw result.error;
  }
  return result.value;
}

async function start(
  database: ReturnType<typeof openTestDatabase>['database'],
) {
  const app = createLocalApp(async () => database, now);
  const workspace = value(await app.initialize());
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  return { workspace, app, scope, library: app.library(scope) };
}

test('nâng schema từ T01, giữ hồ sơ và tìm được dữ liệu Unicode sau khi mở lại DB', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-library-'));
  const path = join(directory, 'gstudy.sqlite');
  try {
    const connection = openTestDatabase(path);
    let materialId: string;
    let ownerId: string;
    try {
      const { database } = connection;
      await database.execute('PRAGMA foreign_keys = ON');
      await database.transaction(async transaction => {
        for (const sql of localProfileMigration) {
          await transaction.execute(sql);
        }
        await transaction.execute(
          "INSERT INTO local_profiles (id, created_at) VALUES ('owner', 'created')",
        );
        await transaction.execute(
          `INSERT INTO language_profiles
             (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
           VALUES ('language', 'owner', 'created', 'updated', 'en', 'vi', 'en-US', 35)`,
        );
        await transaction.execute(
          `INSERT INTO app_settings
             (id, owner_id, created_at, updated_at, active_language_profile_id, ai_enabled, ui_locale)
           VALUES ('settings', 'owner', 'created', 'updated', 'language', 0, 'vi')`,
        );
        await transaction.execute('PRAGMA user_version = 1');
      });
      const { workspace, library, app, scope } = await start(database);
      expect(workspace).toMatchObject({
        profile: { id: 'owner', createdAt: 'created' },
        languageProfile: { id: 'language', dailyReviewGoal: 35 },
        settings: {
          id: 'settings',
          activeLanguageProfileId: 'language',
          themeMode: 'system',
        },
      });
      expect((await database.execute('PRAGMA user_version')).rows).toEqual([
        { user_version: 31 },
      ]);
      expect(value(await library.list({ archived: false, query: '' }))).toEqual(
        [],
      );
      const material = value(await library.save(draft, null));
      materialId = material.id;
      ownerId = scope.ownerId;
      expect(material).toMatchObject({
        contentVersion: 1,
        tags: ['Ngữ pháp'],
        sourceText: draft.sourceText,
      });
      const { rows } = await database.execute(
        'SELECT text, start_offset, end_offset FROM segments WHERE material_id = ? ORDER BY order_index',
        [materialId],
      );
      expect(rows.map(row => row.text)).toEqual([
        'Dr. Smith paid 3.14.',
        '🙂 Hello!',
      ]);
      for (const row of rows) {
        expect(
          draft.sourceText.slice(
            Number(row.start_offset),
            Number(row.end_offset),
          ),
        ).toBe(row.text);
      }
      const other = app.library({
        ...scope,
        languageProfileId: 'missing-profile',
      });
      expect(await other.get(materialId)).toEqual({
        kind: 'left',
        error: { code: 'notFound' },
      });
    } finally {
      connection.close();
    }
    const reopened = openTestDatabase(path);
    try {
      const { scope, library } = await start(reopened.database);
      expect(scope.ownerId).toBe(ownerId);
      for (const query of ['NGỮ PHÁP', 'TƯ\u0300 VỰNG']) {
        expect(
          value(await library.list({ archived: false, query })).map(
            item => item.id,
          ),
        ).toEqual([materialId]);
      }
      expect(
        value(await library.list({ archived: false, query: "%_'" })),
      ).toEqual([]);
    } finally {
      reopened.close();
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('lỗi ghi câu khi sửa nguồn giữ nguyên tài liệu và vị trí đọc của phiên bản cũ', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { library } = await start(database);
    const original = value(await library.save(draft, null));
    const before = await database.execute(
      'SELECT segment_id, content_version FROM reading_progress',
    );
    await database.execute(
      "CREATE TRIGGER fail_new_version BEFORE INSERT ON segments WHEN NEW.content_version > 1 BEGIN SELECT RAISE(ABORT, 'failure'); END",
    );
    expect(
      await library.save(
        { ...draft, sourceText: 'New edition.' },
        original,
        true,
      ),
    ).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    expect(value(await library.get(original.id))).toEqual(original);
    expect(
      await database.execute(
        'SELECT segment_id, content_version FROM reading_progress',
      ),
    ).toEqual(before);
    expect(
      (await database.execute('SELECT DISTINCT content_version FROM segments'))
        .rows,
    ).toEqual([{ content_version: 1 }]);
  } finally {
    close();
  }
});

test('chặn dữ liệu rỗng/quá dài và rollback graph khi ghi câu lỗi', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { library } = await start(database);
    for (const [input, reason] of [
      [{ ...draft, title: '  ' }, 'titleRequired'],
      [{ ...draft, title: '🙂'.repeat(61) }, 'titleLength'],
      [{ ...draft, sourceText: ' \r\n' }, 'sourceRequired'],
      [{ ...draft, sourceText: 'a'.repeat(30_001) }, 'sourceLength'],
    ] as const) {
      expect(await library.save(input, null)).toEqual({
        kind: 'left',
        error: { code: 'validation', reason },
      });
    }
    await database.execute(
      "CREATE TRIGGER fail_segment BEFORE INSERT ON segments BEGIN SELECT RAISE(ABORT, 'failure'); END",
    );
    expect(await library.save(draft, null)).toMatchObject({
      kind: 'left',
      error: { code: 'storage' },
    });
    for (const table of ['materials', 'segments', 'reading_progress']) {
      expect(
        (await database.execute('SELECT COUNT(*) AS count FROM ' + table)).rows,
      ).toEqual([{ count: 0 }]);
    }
  } finally {
    close();
  }
});

test('giữ tiến độ khi sửa metadata, sau xác nhận thì tăng phiên bản và giữ câu cũ', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { library } = await start(database);
    const first = value(await library.save(draft, null));
    const progress = async () =>
      (
        await database.execute(
          'SELECT content_version, segment_id, revision FROM reading_progress WHERE material_id = ?',
          [first.id],
        )
      ).rows[0];
    const initialProgress = await progress();
    const changedTitle = value(
      await library.save({ ...draft, title: 'Tiêu đề mới' }, first),
    );
    expect(changedTitle.contentVersion).toBe(1);
    expect(await progress()).toEqual(initialProgress);
    expect(await library.save(draft, first)).toMatchObject({
      kind: 'left',
      error: { code: 'conflict' },
    });
    const change = { ...draft, sourceText: 'New text. New sentence.' };
    expect(await library.save(change, changedTitle)).toEqual({
      kind: 'left',
      error: { code: 'sourceConfirmationRequired' },
    });
    const second = value(await library.save(change, changedTitle, true));
    expect(second.contentVersion).toBe(2);
    expect(
      (
        await database.execute(
          'SELECT content_version, text FROM segments WHERE material_id = ? ORDER BY content_version, order_index',
          [first.id],
        )
      ).rows,
    ).toEqual([
      { content_version: 1, text: 'Dr. Smith paid 3.14.' },
      { content_version: 1, text: '🙂 Hello!' },
      { content_version: 2, text: 'New text.' },
      { content_version: 2, text: 'New sentence.' },
    ]);
    const {
      rows: [startOfSecond],
    } = await database.execute(
      'SELECT id FROM segments WHERE material_id = ? AND content_version = 2 AND order_index = 0',
      [first.id],
    );
    expect(await progress()).toEqual({
      content_version: 2,
      segment_id: startOfSecond.id,
      revision: 2,
    });
  } finally {
    close();
  }
});

test('lưu trữ và khôi phục qua bộ lọc, giữ lịch sử và sắp xếp theo lần cập nhật', async () => {
  const { database, close } = openTestDatabase();
  try {
    let tick = 0;
    const app = createLocalApp(
      async () => database,
      () => new Date(now().getTime() + tick++),
    );
    const { profile, languageProfile } = value(await app.initialize());
    const library = app.library({
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    });
    const first = value(await library.save(draft, null));
    const second = value(
      await library.save({ ...draft, title: 'Mới hơn' }, null),
    );
    const list = async (archived: boolean) =>
      value(await library.list({ archived, query: '' })).map(item => item.id);
    expect(await list(false)).toEqual([second.id, first.id]);
    const archived = value(await library.setArchived(first, true));
    expect(await list(false)).toEqual([second.id]);
    expect(await list(true)).toEqual([first.id]);
    expect(value(await library.get(first.id)).sourceText).toBe(
      draft.sourceText,
    );
    expect(
      (
        await database.execute(
          'SELECT count(*) AS count FROM segments WHERE material_id = ?',
          [first.id],
        )
      ).rows,
    ).toEqual([{ count: 2 }]);
    value(await library.setArchived(archived, false));
    expect(await list(false)).toEqual([first.id, second.id]);
    expect(await list(true)).toEqual([]);
  } finally {
    close();
  }
});

test('xóa tài liệu đã lưu trữ giữ bài luyện đã nộp và chặn ghi từ bản cũ', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { app, scope, library } = await start(database);
    const material = value(await library.save(draft, null));
    const segment = value(await app.reader(scope).read(material.id))
      .segments[0];
    const dictation = app.dictation(scope, 'en');
    const attempt = value(
      await dictation.open({
        materialId: material.id,
        segmentId: segment.id,
        contentVersion: material.contentVersion,
      }),
    );
    const submitted = value(
      await dictation.submit(attempt, 'Dr. Smith paid 3.14.', false),
    );
    const archived = value(await library.setArchived(material, true));

    expect(await library.remove(material)).toMatchObject({
      kind: 'left',
      error: { code: 'conflict' },
    });
    value(await library.remove(archived));
    expect(value(await library.list({ archived: true, query: '' }))).toEqual(
      [],
    );
    expect(await app.reader(scope).read(material.id)).toMatchObject({
      kind: 'left',
      error: { code: 'notFound' },
    });
    expect(
      value(await dictation.readResult(submitted.id)).attempt.referenceText,
    ).toBe(segment.text);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    close();
  }
});
