const uuid = `lower(
  hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' ||
  substr('89ab', 1 + abs(random() % 4), 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
)`;

const localRecordColumns = `
  id TEXT NOT NULL PRIMARY KEY DEFAULT (${uuid}),
  owner_id TEXT NOT NULL REFERENCES local_profiles (id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
`;

export const localProfileMigration = [
  `CREATE TABLE local_profiles (
    id TEXT NOT NULL PRIMARY KEY DEFAULT (${uuid}),
    singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1),
    created_at TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE language_profiles (
    ${localRecordColumns},
    target_language TEXT NOT NULL,
    explanation_language TEXT NOT NULL,
    locale TEXT NOT NULL,
    daily_review_goal INTEGER NOT NULL CHECK (daily_review_goal BETWEEN 1 AND 100),
    preferred_voice TEXT,
    UNIQUE (owner_id, id)
  ) STRICT`,
  `CREATE TABLE app_settings (
    ${localRecordColumns},
    singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1),
    active_language_profile_id TEXT NOT NULL,
    ai_enabled INTEGER NOT NULL CHECK (ai_enabled IN (0, 1)),
    provider_config_id TEXT,
    ui_locale TEXT NOT NULL,
    FOREIGN KEY (owner_id, active_language_profile_id)
      REFERENCES language_profiles (owner_id, id)
  ) STRICT`,
] as const;
