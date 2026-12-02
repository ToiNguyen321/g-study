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
import { speakingMigration } from '@/data/datasources/local/sqlite/migrations/012-speaking';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createSqliteMaterialRepository } from '@/data/repositories/material/sqlite-material-repository';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { createLibrary } from '@/domain/use-cases/material/library';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

test('migration 12 → 13 giữ từ vựng và thẻ ôn hiện có; rollback toàn bộ nếu xung đột', async () => {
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
        ...speakingMigration,
      ]) {
        await tx.execute(sql);
      }
      await tx.execute('PRAGMA user_version = 12');
    });

    const { profile, languageProfile } = value(
      await createSqliteLocalProfileRepository(database, now).initialize(),
    );
    const scope = {
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    };
    value(
      await createLibrary(
        createSqliteMaterialRepository(database, scope, now),
        englishLanguageProcessor,
      ).save({ title: 'Source', sourceText: 'Hello there.', tags: [] }, null),
    );
    const vocabulary = createVocabulary(
      createSqliteVocabularyRepository(database, scope, 'vi', now),
      englishLanguageProcessor,
    );
    const wordId = value(
      await vocabulary.save({
        word: {
          surfaceForm: 'habit',
          type: 'word',
          personalNote: '',
        },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'thói quen',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
      }),
    );

    await database.execute('CREATE TABLE review_logs (fixture TEXT)');
    await expect(migrateLocalDatabase(database)).rejects.toThrow();
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 12 },
    ]);
    expect(
      (
        await database.execute(
          "SELECT name FROM sqlite_master WHERE name = 'mistakes'",
        )
      ).rows,
    ).toHaveLength(0);

    await database.execute('DROP TABLE review_logs');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA user_version')).rows).toEqual([
      { user_version: 14 },
    ]);
    expect(value(await vocabulary.get(wordId)).senses).toHaveLength(1);
    expect(
      (await database.execute('SELECT id FROM review_cards')).rows,
    ).toHaveLength(1);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    close();
  }
});
