import type { SqliteDatabase } from './database';
import { localProfileMigration } from './migrations/001-local-profile';
import { libraryMigration } from './migrations/002-library';
import { themeModeMigration } from './migrations/003-theme-mode';
import { readerMigration } from './migrations/004-reader';
import { vocabularyMigration } from './migrations/005-vocabulary';
import { aiCacheMigration } from './migrations/006-ai-cache';
import { translationMigration } from './migrations/007-translation';
import { readingLineSpacingMigration } from './migrations/008-reading-line-spacing';
import { referenceAudioMigration } from './migrations/009-reference-audio';
import { dictationMigration } from './migrations/010-dictation';
import { recordingMigration } from './migrations/011-recording';

import { speakingMigration } from './migrations/012-speaking';
import { reviewMistakesMigration } from './migrations/013-review-mistakes';
import { annotationColorMigration } from './migrations/014-annotation-color';
import { autoSaveHighlightedVocabularyMigration } from './migrations/015-auto-save-highlighted-vocabulary';
import { offlineTtsMigration } from './migrations/016-offline-tts';
import { smartFlashcardsMigration } from './migrations/017-smart-flashcards';
import { readerNoteSensesMigration } from './migrations/018-reader-note-senses';
import { languageProfileArchiveMigration } from './migrations/019-language-profile-archive';
import { learningSetupMigration } from './migrations/020-learning-setup';

const migrations = [
  localProfileMigration,
  libraryMigration,
  themeModeMigration,
  readerMigration,
  vocabularyMigration,
  aiCacheMigration,
  translationMigration,
  readingLineSpacingMigration,
  referenceAudioMigration,
  dictationMigration,
  recordingMigration,
  speakingMigration,
  reviewMistakesMigration,
  annotationColorMigration,
  autoSaveHighlightedVocabularyMigration,
  offlineTtsMigration,
  smartFlashcardsMigration,
  readerNoteSensesMigration,
  languageProfileArchiveMigration,
  learningSetupMigration,
];

/** Enables connection constraints and upgrades to the current schema without dropping data. */
export async function migrateLocalDatabase(database: SqliteDatabase) {
  await database.execute('PRAGMA foreign_keys = ON');
  await database.execute('PRAGMA journal_mode = WAL');

  await database.transaction(async transaction => {
    const { rows } = await transaction.execute('PRAGMA user_version');
    const version = rows[0]?.user_version;
    if (
      typeof version !== 'number' ||
      !Number.isInteger(version) ||
      version < 0 ||
      version > migrations.length
    ) {
      throw new Error('Unsupported local database schema version.');
    }

    for (let index = version; index < migrations.length; index++) {
      for (const statement of migrations[index]) {
        await transaction.execute(statement);
      }
      await transaction.execute(`PRAGMA user_version = ${index + 1}`);
    }
  });
}
