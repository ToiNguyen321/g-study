import { userDataDeletionMigration } from './migrations/037-user-data-deletion';
import { updateNoticePresentationMigration } from './migrations/035-update-notice-presentation';
import { dailyEnglishRotationMigration } from './migrations/034-daily-english-rotation';
import { dailyEnglishMigration } from './migrations/033-daily-english';
import { reconcileLegacyOnboarding } from './compatibility/legacy-onboarding';
import { DatabaseMigrationError } from './migration-error';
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
import { onboardingMigration } from './migrations/019-onboarding';
import { vocabularyDeckMigration } from './migrations/020-vocabulary-decks';
import { dictionaryRegistryMigration } from './migrations/021-dictionary-registry';
import { dictionaryProvenanceMigration } from './migrations/022-dictionary-provenance';
import { deckScopeGuardsMigration } from './migrations/023-deck-scope-guards';
import { bootstrapStateMigration } from './migrations/024-bootstrap-state';
import { onboardingTargetMigration } from './migrations/025-onboarding-target';

import { learningContentMigration } from './migrations/026-learning-content';

import { learningAnalyticsMigration } from './migrations/027-learning-analytics';
import { studySegmentContentVersionMigration } from './migrations/028-study-segment-content-version';
import { studySegmentCheckpointMetadataMigration } from './migrations/029-study-segment-checkpoint-metadata';
import { studySegmentAttemptMigration } from './migrations/030-study-segment-attempt';
import { pronunciationDetailsMigration } from './migrations/031-pronunciation-details';
import { remoteUpdatesMigration } from './migrations/032-remote-updates';
import { appUpdatePolicyMigration } from './migrations/036-app-update-policy';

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
  onboardingMigration,
  vocabularyDeckMigration,
  dictionaryRegistryMigration,
  dictionaryProvenanceMigration,
  deckScopeGuardsMigration,
  bootstrapStateMigration,
  onboardingTargetMigration,
  learningContentMigration,
  learningAnalyticsMigration,
  studySegmentContentVersionMigration,
  studySegmentCheckpointMetadataMigration,
  studySegmentAttemptMigration,
  pronunciationDetailsMigration,
  remoteUpdatesMigration,
  dailyEnglishMigration,
  dailyEnglishRotationMigration,
  updateNoticePresentationMigration,
  appUpdatePolicyMigration,
  userDataDeletionMigration,
];

/** Enables connection constraints and upgrades to the current schema without dropping data. */
export async function migrateLocalDatabase(database: SqliteDatabase) {
  await database.execute('PRAGMA foreign_keys = ON');
  await database.execute('PRAGMA journal_mode = WAL');

  let fromVersion: number | null = null;
  try {
    await database.transaction(async transaction => {
      const { rows } = await transaction.execute('PRAGMA user_version');
      const version = rows[0]?.user_version;
      if (
        typeof version !== 'number' ||
        !Number.isInteger(version) ||
        version < 0 ||
        version > migrations.length
      ) {
        throw new DatabaseMigrationError(
          'unsupportedVersion',
          typeof version === 'number' ? version : null,
          migrations.length,
        );
      }

      fromVersion = version;
      await reconcileLegacyOnboarding(transaction, version);

      for (let index = version; index < migrations.length; index++) {
        if (index === 22) {
          // Early worktree versions of migration 20 did not yet persist receipt details.
          await transaction.execute(
            'CREATE TABLE IF NOT EXISTS vocabulary_import_receipts (owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL, action_id TEXT NOT NULL, result_count INTEGER NOT NULL, deck_id TEXT, created_at TEXT NOT NULL, PRIMARY KEY(owner_id, language_profile_id, action_id)) STRICT',
          );
          const columns = await transaction.execute(
            'PRAGMA table_info(vocabulary_import_receipts)',
          );
          if (!columns.rows.some(row => row.name === 'result_details')) {
            await transaction.execute(
              `ALTER TABLE vocabulary_import_receipts ADD COLUMN result_details TEXT NOT NULL DEFAULT '{"words":0,"senses":0,"cards":0,"memberships":0,"skipped":0,"missing":0}' CHECK(json_valid(result_details))`,
            );
          }
        }
        const migration = migrations[index];
        if (typeof migration === 'function') {
          await migration(transaction);
        } else {
          for (const statement of migration) {
            await transaction.execute(statement);
          }
        }
        if (index === 23) {
          // Capture the pre-migration schema version, not whether user data happens to be empty.
          await transaction.execute(
            'INSERT INTO bootstrap_state (singleton, fresh_install) VALUES (1, ?)',
            [Number(version === 0)],
          );
        }
        await transaction.execute(`PRAGMA user_version = ${index + 1}`);
      }
    });
  } catch (cause) {
    if (cause instanceof DatabaseMigrationError) throw cause;
    throw new DatabaseMigrationError(
      'migrationFailed',
      fromVersion,
      migrations.length,
      cause,
    );
  }
}
