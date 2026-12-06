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
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteReaderRepository } from '@/data/repositories/reader/sqlite-reader-repository';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createLocalApp } from '@/di/local-app';
import { readerWords } from '@/domain/use-cases/reader/selection';
import { createReaderMarkLookup } from '@/domain/use-cases/vocabulary/reader-marks';

import { openTestDatabase } from '../test-utils/open-test-database';
import { seedLegacyWorkspace } from '../test-utils/seed-legacy-workspace';

const timestamp = '2026-12-02T04:00:00.000Z';
const word = {
  surfaceForm: ' Café ',
  type: 'word' as const,
  personalNote: 'Chú thích',
};
const none = { kind: 'none' } as const;
const meaning = {
  meaning: 'Quán cà phê',
  definition: '',
  example: '',
  exampleTranslation: '',
};

function value<T>(result: ResultState<T, unknown>): T {
  if (result.kind === 'left') {
    throw result.error;
  }
  return result.value;
}

async function start(
  database: ReturnType<typeof openTestDatabase>['database'],
) {
  const app = createLocalApp(
    async () => database,
    () => new Date(timestamp),
  );
  const workspace = value(await app.initialize());
  const scope = {
    ownerId: workspace.profile.id,
    languageProfileId: workspace.languageProfile.id,
  };
  return {
    app,
    scope,
    vocabulary: app.vocabulary(scope, 'vi'),
    library: app.library(scope),
    reader: app.reader(scope),
  };
}

test('lưu từ chưa nghĩa, thêm đúng một thẻ cho mỗi nghĩa và tìm từ sau mở lại DB', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'gstudy-vocabulary-'));
  const path = join(directory, 'gstudy.sqlite');
  let connection = openTestDatabase(path);
  try {
    const { vocabulary } = await start(connection.database);
    expect(
      await vocabulary.save({
        word: { ...word, surfaceForm: ' ' },
        sense: none,
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'termRequired' } });
    const id = value(await vocabulary.save({ word, sense: none }));
    expect(value(await vocabulary.get(id))).toMatchObject({
      surfaceForm: 'Café',
      status: 'new',
      senses: [],
      nextDueAt: null,
    });
    const sense = value(await vocabulary.saveSense(id, meaning));
    expect(
      await vocabulary.saveSense(id, { ...meaning, meaning: ' QUÁN CÀ PHÊ ' }),
    ).toMatchObject({ kind: 'left', error: { code: 'duplicateSense' } });
    value(
      await vocabulary.saveSense(
        id,
        { ...meaning, meaning: 'Địa điểm', definition: 'Một định nghĩa' },
        sense,
      ),
    );
    const record = value(await vocabulary.get(id));
    value(await vocabulary.setStatus(record, 'familiar'));

    connection.close();
    connection = openTestDatabase(path);
    const reopened = (await start(connection.database)).vocabulary;
    for (const query of ['CAFE\u0301', 'ĐỊA ĐIỂM']) {
      const items = value(
        await reopened.list({ query, status: 'familiar', archived: false }),
      );
      expect(items.map(entry => entry.id)).toEqual([id]);
    }
    expect(
      (
        await connection.database.execute(
          'SELECT sense_id, direction, due_at, interval_days, repetitions, lapses FROM review_cards',
        )
      ).rows,
    ).toEqual([
      {
        sense_id: sense.id,
        direction: 'targetToExplanation',
        due_at: timestamp,
        interval_days: 0,
        repetitions: 0,
        lapses: 0,
      },
    ]);
  } finally {
    connection.close();
    rmSync(directory, { force: true, recursive: true });
  }
});

test('gắn đúng hai lần xuất hiện, tái dùng từ cũ theo lựa chọn, giữ nghĩa riêng và ảnh chụp', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { library, reader, vocabulary, app, scope } = await start(database);
    const material = value(
      await library.save(
        { title: 'Nguồn', sourceText: '🙂 Café café.', tags: [] },
        null,
      ),
    );
    const [segment] = value(await reader.read(material.id)).segments;
    const [first, last] = readerWords(segment.text);
    const location = {
      materialId: material.id,
      contentVersion: material.contentVersion,
      segmentId: segment.id,
    };
    const firstSource = { ...location, ...first };
    const secondSource = { ...location, ...last };
    const id = value(
      await vocabulary.save({
        word,
        source: secondSource,
        sense: { kind: 'new', draft: meaning },
      }),
    );
    expect(
      await vocabulary.save({
        word: { ...word, surfaceForm: 'CAFE\u0301' },
        source: firstSource,
        sense: none,
      }),
    ).toEqual({
      kind: 'left',
      error: { code: 'duplicateWord', existingId: id },
    });
    const secondMeaning = { ...meaning, meaning: 'Đồ uống' };
    value(
      await vocabulary.save({
        word,
        existingId: id,
        source: firstSource,
        sense: { kind: 'new', draft: secondMeaning },
      }),
    );
    const current = value(await vocabulary.get(id));
    expect(current.senses.map(item => item.meaning).sort()).toEqual([
      'Quán cà phê',
      'Đồ uống',
    ]);
    const originalSense = current.senses.find(
      item => item.meaning === meaning.meaning,
    );
    if (!originalSense) {
      throw new Error('Expected original sense.');
    }
    value(
      await vocabulary.save({
        word,
        existingId: id,
        source: secondSource,
        sense: { kind: 'existing', id: originalSense.id },
      }),
    );
    expect(value(await vocabulary.get(id)).occurrences).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          ...secondSource,
          senseId: originalSense.id,
          contextSnapshot: segment.text,
          currentSource: true,
        }),
        expect.objectContaining({
          ...firstSource,
          contextSnapshot: segment.text,
          currentSource: true,
        }),
      ]),
    );
    expect(value(await vocabulary.get(id)).occurrences).toHaveLength(2);
    expect(
      (await database.execute('SELECT id FROM review_cards')).rows,
    ).toHaveLength(2);
    const foreign = app.vocabulary(
      { ...scope, languageProfileId: 'other' },
      'vi',
    );
    expect(await foreign.get(id)).toMatchObject({
      kind: 'left',
      error: { code: 'notFound' },
    });
    expect(await foreign.setStatus(current, 'mastered')).toMatchObject({
      kind: 'left',
      error: { code: 'notFound' },
    });
    expect(
      await vocabulary.save({
        word: { ...word, surfaceForm: 'Wrong cut' },
        source: { ...secondSource, start: 0, end: 1, text: segment.text[0] },
        sense: none,
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'invalidSelection' } });
    value(
      await library.save(
        { ...material, sourceText: 'New material.' },
        material,
        true,
      ),
    );
    expect(
      await vocabulary.save({
        word,
        existingId: id,
        source: firstSource,
        sense: none,
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'staleSource' } });
    expect(
      value(await vocabulary.get(id)).occurrences.every(
        item => !item.currentSource && item.contextSnapshot === segment.text,
      ),
    ).toBe(true);
  } finally {
    close();
  }
});

test('archive loại thẻ khỏi hàng ôn, giữ lịch và trạng thái học khi khôi phục', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { vocabulary } = await start(database);
    const id = value(
      await vocabulary.save({ word, sense: { kind: 'new', draft: meaning } }),
    );
    value(
      await vocabulary.setStatus(value(await vocabulary.get(id)), 'mastered'),
    );
    const before = (
      await database.execute(
        'SELECT id, due_at, revisions.revision FROM review_cards revisions',
      )
    ).rows;
    value(await vocabulary.setArchived(value(await vocabulary.get(id)), true));
    expect(
      value(await vocabulary.list({ query: '', archived: false })),
    ).toEqual([]);
    const [archived] = value(
      await vocabulary.list({ query: '', archived: true }),
    );
    expect(archived).toMatchObject({ id, status: 'mastered', archived: true });
    expect(
      (await database.execute('SELECT id FROM active_review_cards')).rows,
    ).toEqual([]);
    expect(
      await vocabulary.save({ word, existingId: id, sense: none }),
    ).toMatchObject({ kind: 'left', error: { code: 'archived' } });
    value(await vocabulary.setArchived(archived, false));
    expect(value(await vocabulary.get(id))).toMatchObject({
      status: 'mastered',
      archived: false,
      nextDueAt: timestamp,
    });
    expect(
      (
        await database.execute(
          'SELECT id, due_at, revision FROM active_review_cards',
        )
      ).rows,
    ).toEqual(before);
  } finally {
    close();
  }
});

test('chỉ đánh dấu occurrence đã lưu đúng bài, version, câu và vị trí; không nhận diện từ thủ công', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { vocabulary, library, reader } = await start(database);
    const material = value(
      await library.save(
        {
          title: 'Nguồn mới',
          sourceText: 'Café or CAFE\u0301 AU LAIT, then cafeteria. Café again.',
          tags: [],
        },
        null,
      ),
    );
    const [segment, nextSegment] = value(
      await reader.read(material.id),
    ).segments;
    const id = value(await vocabulary.save({ word, sense: none }));
    value(
      await vocabulary.setStatus(value(await vocabulary.get(id)), 'learning'),
    );
    value(
      await vocabulary.save({
        word: { ...word, surfaceForm: 'Café au lait', type: 'phrase' },
        sense: none,
      }),
    );
    const marks = createReaderMarkLookup(
      value(await vocabulary.readerVocabulary(material.id, 1)),
    )(segment);
    expect(marks).toEqual([]);
    const selected = readerWords(segment.text)[2];
    value(
      await vocabulary.save({
        word,
        existingId: id,
        sense: { kind: 'new', draft: meaning },
        source: {
          materialId: material.id,
          contentVersion: 1,
          segmentId: segment.id,
          ...selected,
        },
      }),
    );
    const withOccurrence = createReaderMarkLookup(
      value(await vocabulary.readerVocabulary(material.id, 1)),
    )(segment);
    expect(withOccurrence.map(item => [item.text, item.status])).toEqual([
      ['CAFE\u0301', 'learning'],
    ]);
    expect(withOccurrence.map(item => item.meaning)).toEqual([meaning.meaning]);
    expect(withOccurrence[0]).toMatchObject({
      start: selected.start,
      end: selected.end,
    });
    const lookup = createReaderMarkLookup(
      value(await vocabulary.readerVocabulary(material.id, 1)),
    );
    expect(lookup(nextSegment)).toEqual([]);
    // Even an occurrence in the same sentence is rejected if the original range no longer matches.
    expect(lookup({ ...segment, text: 'Changed source.' })).toEqual([]);
    expect(
      createReaderMarkLookup(
        value(await vocabulary.readerVocabulary(material.id, 2)),
      )(segment),
    ).toEqual([]);
    const another = value(
      await library.save(
        { title: 'Bài khác', sourceText: segment.text, tags: [] },
        null,
      ),
    );
    const [anotherSegment] = value(await reader.read(another.id)).segments;
    expect(
      createReaderMarkLookup(
        value(await vocabulary.readerVocabulary(another.id, 1)),
      )(anotherSegment),
    ).toEqual([]);
    value(await vocabulary.setArchived(value(await vocabulary.get(id)), true));
    expect(
      createReaderMarkLookup(
        value(await vocabulary.readerVocabulary(material.id, 1)),
      )(segment),
    ).toEqual([]);
  } finally {
    close();
  }
});

test('lỗi khi ghi thẻ rollback toàn bộ từ và nghĩa, rồi lưu lại được', async () => {
  const { database, close } = openTestDatabase();
  try {
    const { vocabulary } = await start(database);
    await database.execute(
      "CREATE TRIGGER fail_card BEFORE INSERT ON review_cards BEGIN SELECT RAISE(ABORT, 'failed'); END",
    );
    expect(
      await vocabulary.save({ word, sense: { kind: 'new', draft: meaning } }),
    ).toMatchObject({ kind: 'left', error: { code: 'storage' } });
    for (const table of ['vocabulary', 'vocabulary_senses', 'review_cards']) {
      expect(
        (await database.execute(`SELECT id FROM ${table}`)).rows,
      ).toHaveLength(0);
    }
    await database.execute('DROP TRIGGER fail_card');
    expect(
      await vocabulary.save({ word, sense: { kind: 'new', draft: meaning } }),
    ).toMatchObject({ kind: 'right' });
  } finally {
    close();
  }
});

test('migration 5 giữ dữ liệu Reader và rollback nếu schema bị xung đột', async () => {
  const { database, close } = openTestDatabase();
  try {
    const before = [
      localProfileMigration,
      libraryMigration,
      themeModeMigration,
      readerMigration,
    ];
    for (const migration of before) {
      for (const statement of migration) {
        await database.execute(statement);
      }
    }
    await database.execute('PRAGMA user_version = 4');
    const now = () => new Date(timestamp);
    const workspace = await seedLegacyWorkspace(database, now);
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = createLibrary(
      createSqliteMaterialRepository(database, scope, now),
      englishLanguageProcessor,
    );
    const reader = createSqliteReaderRepository(database, scope, now);
    const material = value(
      await library.save(
        { title: 'Legacy', sourceText: 'Keep this.', tags: [] },
        null,
      ),
    );
    const {
      rows: [legacySegment],
    } = await database.execute(
      'SELECT id FROM segments WHERE material_id = ? AND order_index = 0',
      [material.id],
    );
    if (typeof legacySegment?.id !== 'string')
      throw new Error('Missing legacy segment.');

    await database.execute(
      `INSERT INTO annotations
       (owner_id, material_id, content_version, segment_id, start_offset, end_offset, selected_text, kind, note, created_at, updated_at)
       VALUES (?, ?, 1, ?, 0, 4, 'Keep', 'note', 'Preserve this annotation', ?, ?)`,
      [scope.ownerId, material.id, legacySegment.id, timestamp, timestamp],
    );
    await database.execute('CREATE TABLE review_cards (legacy TEXT)');
    await database.execute('INSERT INTO review_cards VALUES (?)', ['keep']);
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 4 },
    ]);
    expect(
      (
        await database.execute(
          "SELECT name FROM sqlite_master WHERE name = 'vocabulary'",
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (await database.execute('SELECT legacy FROM review_cards')).rows,
    ).toEqual([{ legacy: 'keep' }]);
    expect(
      (
        await database.execute(
          "SELECT name FROM sqlite_master WHERE name = 'annotations'",
        )
      ).rows,
    ).toHaveLength(1);
    await database.execute('DROP TABLE review_cards');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 25 },
    ]);
    expect(value(await reader.read(material.id)).annotations).toMatchObject([
      {
        materialId: material.id,
        contentVersion: 1,
        segmentId: legacySegment.id,
        start: 0,
        end: 4,
        text: 'Keep',
        kind: 'note',
        note: 'Preserve this annotation',
        color: 'yellow',
      },
    ]);
  } finally {
    close();
  }
});
