import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { localProfileMigration } from '@/data/datasources/local/sqlite/migrations/001-local-profile';
import { libraryMigration } from '@/data/datasources/local/sqlite/migrations/002-library';
import { themeModeMigration } from '@/data/datasources/local/sqlite/migrations/003-theme-mode';
import { readerMigration } from '@/data/datasources/local/sqlite/migrations/004-reader';
import { vocabularyMigration } from '@/data/datasources/local/sqlite/migrations/005-vocabulary';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';

import { openTestDatabase } from '../test-utils/open-test-database';
import { seedLegacyWorkspace } from '../test-utils/seed-legacy-workspace';

test('nâng schema 5 giữ dữ liệu học và cấu hình AI mặc định tắt', async () => {
  const { database, close } = openTestDatabase();
  const now = () => new Date('2026-12-02T05:00:00.000Z');
  try {
    await database.execute('PRAGMA foreign_keys = ON');
    await database.transaction(async tx => {
      for (const statement of [
        ...localProfileMigration,
        ...libraryMigration,
        ...themeModeMigration,
        ...readerMigration,
        ...vocabularyMigration,
      ]) {
        await tx.execute(statement);
      }
      await tx.execute('PRAGMA user_version = 5');
    });

    const local = createSqliteLocalProfileRepository(database, now);
    const workspace = await seedLegacyWorkspace(database, now);
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const vocabulary = createVocabulary(
      createSqliteVocabularyRepository(database, scope, 'vi', now),
      englishLanguageProcessor,
    );
    const saved = await vocabulary.save({
      word: { surfaceForm: 'Rain', type: 'word', personalNote: '' },
      sense: {
        kind: 'new',
        draft: {
          meaning: 'Mưa',
          definition: '',
          example: '',
          exampleTranslation: '',
        },
      },
    });
    expect(saved.kind).toBe('right');

    await database.execute('CREATE TABLE ai_cache (legacy TEXT)');
    await database.execute('INSERT INTO ai_cache VALUES (?)', ['keep']);
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 5 },
    ]);
    expect(
      (await database.execute('SELECT legacy FROM ai_cache')).rows,
    ).toEqual([{ legacy: 'keep' }]);

    await database.execute('DROP TABLE ai_cache');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 30 },
    ]);
    expect(
      (await database.execute('SELECT cache_key FROM ai_cache')).rows,
    ).toEqual([]);
    expect(
      (await database.execute('SELECT id FROM active_review_cards')).rows,
    ).toHaveLength(1);
    expect(await local.initialize()).toMatchObject({
      kind: 'right',
      value: {
        ...workspace,
        settings: {
          ...workspace.settings,
          providerConfigId: null,
          aiEnabled: false,
          autoSaveHighlightedVocabulary: true,
        },
      },
    });
  } finally {
    close();
  }
});
