/** Existing settings default to completed; newly bootstrapped settings opt in explicitly. */
export const onboardingMigration = [
  'ALTER TABLE app_settings ADD COLUMN onboarding_completed INTEGER NOT NULL DEFAULT 1 CHECK (onboarding_completed IN (0, 1))',
  'ALTER TABLE materials ADD COLUMN seed_key TEXT',
  'CREATE UNIQUE INDEX materials_seed_key ON materials (owner_id, language_profile_id, seed_key) WHERE seed_key IS NOT NULL',
] as const;
