const id = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

export const vocabularyDeckMigration = [
  `CREATE TABLE vocabulary_decks (id TEXT NOT NULL PRIMARY KEY DEFAULT (${id}), owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL, name TEXT NOT NULL, normalized_name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0,1)), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, revision INTEGER NOT NULL DEFAULT 1, UNIQUE(owner_id,id), FOREIGN KEY(owner_id, language_profile_id) REFERENCES language_profiles(owner_id,id)) STRICT`,
  'CREATE UNIQUE INDEX vocabulary_deck_name ON vocabulary_decks(owner_id, language_profile_id, normalized_name) WHERE deleted_at IS NULL',
  `CREATE TABLE vocabulary_deck_items (id TEXT NOT NULL PRIMARY KEY DEFAULT (${id}), owner_id TEXT NOT NULL, deck_id TEXT NOT NULL, sense_id TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT, revision INTEGER NOT NULL DEFAULT 1, FOREIGN KEY(owner_id, deck_id) REFERENCES vocabulary_decks(owner_id,id), FOREIGN KEY(sense_id) REFERENCES vocabulary_senses(id)) STRICT`,
  'CREATE UNIQUE INDEX vocabulary_deck_item_identity ON vocabulary_deck_items(owner_id, deck_id, sense_id) WHERE deleted_at IS NULL',
  'ALTER TABLE review_study_sessions ADD COLUMN deck_id TEXT',
  'CREATE TABLE vocabulary_import_receipts (owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL, action_id TEXT NOT NULL, result_count INTEGER NOT NULL, result_details TEXT NOT NULL CHECK(json_valid(result_details)), deck_id TEXT, created_at TEXT NOT NULL, PRIMARY KEY(owner_id, language_profile_id, action_id)) STRICT',
] as const;
