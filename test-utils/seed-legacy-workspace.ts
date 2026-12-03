import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';

/** Seeds the common workspace columns before a migration runs. */
export async function seedLegacyWorkspace(
  database: SqliteDatabase,
  now: () => Date,
) {
  const createdAt = now().toISOString();
  const profile = { id: '00000000-0000-4000-8000-000000000001', createdAt };
  const languageProfile = {
    id: '00000000-0000-4000-8000-000000000002',
    ownerId: profile.id,
  };
  const settings = {
    id: '00000000-0000-4000-8000-000000000003',
    ownerId: profile.id,
  };
  await database.transaction(async tx => {
    await tx.execute(
      'INSERT INTO local_profiles (id, created_at) VALUES (?, ?)',
      [profile.id, createdAt],
    );
    await tx.execute(
      `INSERT INTO language_profiles
         (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
       VALUES (?, ?, ?, ?, 'en', 'vi', 'en-US', 20)`,
      [languageProfile.id, profile.id, createdAt, createdAt],
    );
    await tx.execute(
      `INSERT INTO app_settings
         (id, owner_id, created_at, updated_at, active_language_profile_id, ai_enabled, ui_locale)
       VALUES (?, ?, ?, ?, ?, 0, 'vi')`,
      [settings.id, profile.id, createdAt, createdAt, languageProfile.id],
    );
  });
  return { profile, languageProfile, settings };
}
