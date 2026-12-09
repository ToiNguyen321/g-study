import { localProfileMigration } from '../migrations/001-local-profile';
import { libraryMigration } from '../migrations/002-library';
import { themeModeMigration } from '../migrations/003-theme-mode';
import { readerMigration } from '../migrations/004-reader';
import { vocabularyMigration } from '../migrations/005-vocabulary';
import { aiCacheMigration } from '../migrations/006-ai-cache';
import { translationMigration } from '../migrations/007-translation';
import { readingLineSpacingMigration } from '../migrations/008-reading-line-spacing';
import { referenceAudioMigration } from '../migrations/009-reference-audio';
import { dictationMigration } from '../migrations/010-dictation';
import { recordingMigration } from '../migrations/011-recording';
import { speakingMigration } from '../migrations/012-speaking';
import { reviewMistakesMigration } from '../migrations/013-review-mistakes';
import { annotationColorMigration } from '../migrations/014-annotation-color';
import { autoSaveHighlightedVocabularyMigration } from '../migrations/015-auto-save-highlighted-vocabulary';
import { offlineTtsMigration } from '../migrations/016-offline-tts';
import { smartFlashcardsMigration } from '../migrations/017-smart-flashcards';
import { migrateLocalDatabase } from '../migrate';
import { openTestDatabase } from '../../../../../../test-utils/open-test-database';
import { seedLegacyWorkspace } from '../../../../../../test-utils/seed-legacy-workspace';
import type { SqliteDatabase } from '../database';
const legacyBase = [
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
];

const now = () => new Date('2026-12-06T00:00:00.000Z');
async function fixture(db: SqliteDatabase) {
  for (const migration of legacyBase)
    for (const statement of migration) await db.execute(statement);
  const ids = await seedLegacyWorkspace(db, now);
  for (const sql of [
    "ALTER TABLE app_settings ADD COLUMN primary_language TEXT NOT NULL DEFAULT 'en'",
    'ALTER TABLE app_settings ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1',
    'ALTER TABLE app_settings ADD COLUMN onboarding_draft TEXT',
    'ALTER TABLE language_profiles ADD COLUMN archived INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE language_profiles ADD COLUMN learning_goals TEXT NOT NULL DEFAULT '[]'",
    'ALTER TABLE language_profiles ADD COLUMN learning_level TEXT',
    'ALTER TABLE language_profiles ADD COLUMN daily_study_minutes INTEGER NOT NULL DEFAULT 15',
    'PRAGMA user_version=20',
  ])
    await db.execute(sql);
  await db.execute(
    "INSERT INTO materials(owner_id,created_at,updated_at,language_profile_id,title,source_text,tags,search_title,search_tags) VALUES(?,?,?,?,?,?,'[]',?,'')",
    [
      ids.profile.id,
      now().toISOString(),
      now().toISOString(),
      ids.languageProfile.id,
      'Kept lesson',
      'Keep this source.',
      'kept lesson',
    ],
  );
  return ids;
}
test('upgrades the observed pre-public T19 version-20 fingerprint atomically without resetting owner, source or legacy preferences', async () => {
  const { database, close } = openTestDatabase();
  try {
    const ids = await fixture(database);
    await migrateLocalDatabase(database);
    expect(
      (await database.execute('PRAGMA user_version')).rows[0].user_version,
    ).toBe(37);
    expect(
      (await database.execute('SELECT id FROM local_profiles')).rows[0].id,
    ).toBe(ids.profile.id);
    expect(
      (await database.execute('SELECT source_text FROM materials')).rows[0]
        .source_text,
    ).toBe('Keep this source.');
    expect(
      (
        await database.execute(
          'SELECT daily_study_minutes FROM language_profiles',
        )
      ).rows[0].daily_study_minutes,
    ).toBe(15);
    expect(
      (await database.execute('SELECT fresh_install FROM bootstrap_state'))
        .rows[0].fresh_install,
    ).toBe(0);
    expect(
      (await database.execute('PRAGMA table_info(vocabulary_deck_items)')).rows
        .length,
    ).toBeGreaterThan(0);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
    await migrateLocalDatabase(database);
    expect(
      (await database.execute('SELECT count(*) AS n FROM materials')).rows[0].n,
    ).toBe(1);
  } finally {
    close();
  }
});
test('a later migration failure rolls compatibility additions back and preserves version/data for a safe retry', async () => {
  const { database, close } = openTestDatabase();
  try {
    await fixture(database);
    const failing: SqliteDatabase = {
      execute: database.execute,
      transaction: work =>
        database.transaction(tx =>
          work({
            execute: async (sql, params) => {
              if (
                sql.includes('CREATE TRIGGER vocabulary_deck_item_scope_insert')
              )
                throw new Error('Synthetic migration failure');
              return tx.execute(sql, params);
            },
          }),
        ),
    };
    await expect(migrateLocalDatabase(failing)).rejects.toMatchObject({
      reason: 'migrationFailed',
    });
    expect(
      (await database.execute('PRAGMA user_version')).rows[0].user_version,
    ).toBe(20);
    expect(
      (await database.execute('PRAGMA table_info(vocabulary_decks)')).rows,
    ).toEqual([]);
    expect(
      (await database.execute('PRAGMA table_info(materials)')).rows.some(
        r => r.name === 'seed_key',
      ),
    ).toBe(false);
    expect(
      (await database.execute('SELECT source_text FROM materials')).rows[0]
        .source_text,
    ).toBe('Keep this source.');
    await migrateLocalDatabase(database);
    expect((await database.execute('PRAGMA foreign_key_check')).rows).toEqual(
      [],
    );
  } finally {
    close();
  }
});
test('a database from a newer app is rejected without changing its version', async () => {
  const { database, close } = openTestDatabase();
  try {
    await database.execute('PRAGMA user_version=999');
    await expect(migrateLocalDatabase(database)).rejects.toMatchObject({
      reason: 'unsupportedVersion',
    });
    expect(
      (await database.execute('PRAGMA user_version')).rows[0].user_version,
    ).toBe(999);
  } finally {
    close();
  }
});
