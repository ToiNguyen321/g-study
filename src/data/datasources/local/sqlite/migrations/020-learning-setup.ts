/** Adds durable setup preferences while preserving existing profile identities. */
export const learningSetupMigration = [
  "ALTER TABLE app_settings ADD COLUMN primary_language TEXT NOT NULL DEFAULT 'vi'",
  'ALTER TABLE app_settings ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1 CHECK (onboarding_completed IN (0, 1))',
  'ALTER TABLE app_settings ADD COLUMN onboarding_draft TEXT',
  "ALTER TABLE language_profiles ADD COLUMN learning_goals TEXT NOT NULL DEFAULT '[]'",
  "ALTER TABLE language_profiles ADD COLUMN learning_level TEXT NOT NULL DEFAULT 'unknown'",
  'ALTER TABLE language_profiles ADD COLUMN daily_study_minutes INTEGER CHECK (daily_study_minutes IS NULL OR daily_study_minutes IN (5, 10, 15, 30))',
  "UPDATE app_settings SET primary_language = COALESCE((SELECT explanation_language FROM language_profiles WHERE owner_id = app_settings.owner_id AND id = app_settings.active_language_profile_id), 'vi')",
] as const;
