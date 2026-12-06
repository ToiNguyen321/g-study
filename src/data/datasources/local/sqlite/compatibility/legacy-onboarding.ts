import type { SqliteExecutor } from '../database';
import { vocabularyDeckMigration } from '../migrations/020-vocabulary-decks';
import { onboardingMigration } from '../migrations/019-onboarding';

/** The retired T19 development registry used version 20 for onboarding/goals, before Decks existed.
 * Fingerprint this exact layout before replaying missing additive DDL. Never lower user_version,
 * reset a database, replay data backfills or rewrite historical migration definitions.
 * Called inside the normal upgrade transaction, so failure rolls back both compatibility DDL and version.
 */
export async function reconcileLegacyOnboarding(
  tx: SqliteExecutor,
  version: number,
): Promise<void> {
  if (version !== 20) return;
  const columns = async (
    table:
      | 'app_settings'
      | 'language_profiles'
      | 'materials'
      | 'review_study_sessions'
      | 'vocabulary_decks'
      | 'vocabulary_import_receipts',
  ) => {
    const { rows } = await tx.execute(`PRAGMA table_info(${table})`);
    return new Set(rows.map(row => row.name));
  };
  const settings = await columns('app_settings');
  if (
    !settings.has('primary_language') ||
    !settings.has('onboarding_draft') ||
    !settings.has('onboarding_completed')
  )
    return;
  const profiles = await columns('language_profiles');
  if (
    ![
      'archived',
      'learning_goals',
      'learning_level',
      'daily_study_minutes',
    ].every(c => profiles.has(c))
  )
    return;
  const decks = await columns('vocabulary_decks');
  const receipts = await columns('vocabulary_import_receipts');
  const sessions = await columns('review_study_sessions');
  const materials = await columns('materials');
  if (
    decks.size ||
    receipts.size ||
    sessions.has('deck_id') ||
    materials.has('seed_key')
  )
    return;
  // Only schema additions are needed for the observed historical layout. Preserve legacy profile fields and learning rows.
  for (const statement of onboardingMigration.slice(1))
    await tx.execute(statement);
  for (const statement of vocabularyDeckMigration) await tx.execute(statement);
}
