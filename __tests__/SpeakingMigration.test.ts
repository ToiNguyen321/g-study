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
import { recordingMigration } from '@/data/datasources/local/sqlite/migrations/011-recording';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { createSqliteDictationRepository } from '@/data/repositories/dictation/sqlite-dictation-repository';
import { createSqliteRecording } from '@/data/repositories/recording/sqlite-recording';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createDictation } from '@/domain/use-cases/dictation/dictation';
import { createTranslation } from '@/domain/use-cases/translation/translation';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

test('migration 11 → 12 giữ bài dịch, chính tả và cờ trợ giúp, đánh giá, bản ghi; lỗi rollback toàn bộ', async () => {
  const { database, close } = openTestDatabase();
  const now = () => new Date('2026-12-02T10:00:00Z');
  try {
    await database.execute('PRAGMA foreign_keys = ON');
    await database.transaction(async tx => {
      for (const sql of [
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
        ...recordingMigration,
      ])
        await tx.execute(sql);
      await tx.execute('PRAGMA user_version = 11');
    });
    const { profile, languageProfile } = value(
      await createSqliteLocalProfileRepository(database, now).initialize(),
    );
    const scope = {
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    };
    const material = value(
      await createLibrary(
        createSqliteMaterialRepository(database, scope, now),
        englishLanguageProcessor,
      ).save({ title: 'Old data', sourceText: 'Hello there.', tags: [] }, null),
    );
    const {
      rows: [segment],
    } = await database.execute(
      'SELECT id FROM segments WHERE material_id = ?',
      [material.id],
    );
    if (typeof segment.id !== 'string') throw new Error('Missing segment');
    const location = {
      materialId: material.id,
      contentVersion: 1,
      segmentId: segment.id,
    };
    const translationRepo = createSqliteTranslationRepository(
      database,
      scope,
      now,
    );
    const translation = createTranslation(
      translationRepo,
      { sourceLanguage: 'en', targetLanguage: 'vi' },
      async () => null,
    );
    const translationDraft = value(await translation.open(location, 'forward'));
    value(await translation.writeAttempt(translationDraft, 'Xin chào.', true));
    value(
      await translationRepo.appendAssessment(translationDraft.id, {
        task: 'assessTranslation',
        source: 'provider',
        metadata: {
          provider: 'fake',
          model: 'fake',
          promptVersion: '1',
          schemaVersion: 1,
        },
        output: {
          summary: 'Good.',
          score: 90,
          metrics: {},
          errors: [],
          suggestions: [],
        },
      }),
    );
    const dictation = createDictation(
      createSqliteDictationRepository(database, scope, now),
      'en',
    );
    const draft = value(await dictation.open(location));
    value(await dictation.submit(draft, 'Hello there.', true));
    const oldTranslation = value(
      await translation.readResult(translationDraft.id),
    );
    const oldDictation = value(await dictation.readResult(draft.id));
    const asset = {
      fileId: '00000000-0000-4000-8000-000000000001',
      checksum: 'a'.repeat(64),
      byteLength: 4000,
      durationMs: 1000,
    };
    const stamp = now().toISOString();
    await database.execute(
      `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type,
      relative_path, byte_length, duration_ms, status, checksum, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, 'recording', 'audio/mp4', ?, 4000, 1000, 'ready', ?, ?, ?)`,
      [
        asset.fileId,
        profile.id,
        material.id,
        segment.id,
        `recordings/${asset.fileId}.m4a`,
        asset.checksum,
        stamp,
        stamp,
      ],
    );
    await database.execute(
      'INSERT INTO recording_drafts VALUES (?, ?, 1, ?, ?)',
      [profile.id, material.id, segment.id, asset.fileId],
    );
    await database.execute(
      'CREATE TABLE attempts_before_speaking (fixture TEXT)',
    );
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 11 },
    ]);
    expect(
      (await database.execute('PRAGMA table_info(recording_drafts)')).rows.some(
        row => row.name === 'speaking_mode',
      ),
    ).toBe(false);
    expect(value(await translation.readResult(translationDraft.id))).toEqual(
      oldTranslation,
    );
    expect(value(await dictation.readResult(draft.id))).toEqual(oldDictation);
    await database.execute('DROP TABLE attempts_before_speaking');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 14 },
    ]);
    expect(value(await translation.readResult(translationDraft.id))).toEqual(
      oldTranslation,
    );
    expect(value(await dictation.readResult(draft.id))).toEqual(oldDictation);
    expect(
      value(await createSqliteRecording(database, scope, now).read(location)),
    ).toEqual({ ...asset, mode: 'readAloud' });
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    close();
  }
});
