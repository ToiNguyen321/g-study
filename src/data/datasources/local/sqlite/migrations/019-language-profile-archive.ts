/** Preserve archived profiles and their learning data across switches and backups. */
export const languageProfileArchiveMigration = [
  'ALTER TABLE language_profiles ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))',
  'CREATE INDEX language_profiles_owner_archive ON language_profiles (owner_id, archived, created_at, id)',
] as const;
