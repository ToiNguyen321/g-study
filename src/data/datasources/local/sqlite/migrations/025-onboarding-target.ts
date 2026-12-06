/** Retains the first lesson intent until navigation is ready after a process restart. */
export const onboardingTargetMigration = [
  'ALTER TABLE app_settings ADD COLUMN onboarding_material_id TEXT',
] as const;
