/** T21 user snapshots only. Downloaded/bundled catalogs remain outside the user database. */
export const learningContentMigration = [
  `CREATE TABLE catalog_deck_links (owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL, catalog_deck_id TEXT NOT NULL, deck_id TEXT NOT NULL, PRIMARY KEY(owner_id,language_profile_id,catalog_deck_id), FOREIGN KEY(owner_id,language_profile_id) REFERENCES language_profiles(owner_id,id), FOREIGN KEY(owner_id,deck_id) REFERENCES vocabulary_decks(owner_id,id)) STRICT`,
  `CREATE TABLE learning_levels (
    owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL,
    level TEXT NOT NULL CHECK(level IN ('A1','A2','B1','B2','C1')),
    source TEXT NOT NULL CHECK(source IN ('self','placement')), attempt_id TEXT,
    updated_at TEXT NOT NULL, PRIMARY KEY(owner_id, language_profile_id),
    FOREIGN KEY(owner_id, language_profile_id) REFERENCES language_profiles(owner_id, id)
  ) STRICT`,
  `CREATE TABLE placement_attempts (
    id TEXT NOT NULL PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-8' || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6)))),
    owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL,
    definition TEXT NOT NULL CHECK(json_valid(definition)), answers TEXT NOT NULL CHECK(json_valid(answers)),
    started_at TEXT NOT NULL, submitted_at TEXT, invalidated_at TEXT, elapsed_ms INTEGER CHECK(elapsed_ms IS NULL OR elapsed_ms>=0), result TEXT CHECK(result IS NULL OR json_valid(result)),
    FOREIGN KEY(owner_id, language_profile_id) REFERENCES language_profiles(owner_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX placement_one_draft ON placement_attempts(owner_id, language_profile_id) WHERE submitted_at IS NULL AND invalidated_at IS NULL`,
  `CREATE INDEX placement_history ON placement_attempts(owner_id, language_profile_id, started_at DESC)`,
  `CREATE TABLE catalog_material_links (
    owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL, lesson_id TEXT NOT NULL, version TEXT NOT NULL,
    material_id TEXT NOT NULL, snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), completed_at TEXT,
    PRIMARY KEY(owner_id, language_profile_id, lesson_id, version),
    FOREIGN KEY(owner_id, language_profile_id) REFERENCES language_profiles(owner_id, id),
    FOREIGN KEY(owner_id, material_id) REFERENCES materials(owner_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX catalog_link_material ON catalog_material_links(owner_id, language_profile_id, material_id)`,
  `CREATE TABLE catalog_quiz_attempts (
    id TEXT NOT NULL PRIMARY KEY, owner_id TEXT NOT NULL, language_profile_id TEXT NOT NULL,
    lesson_id TEXT NOT NULL, version TEXT NOT NULL, material_id TEXT NOT NULL,
    snapshot TEXT NOT NULL CHECK(json_valid(snapshot)), answers TEXT NOT NULL CHECK(json_valid(answers)),
    score INTEGER NOT NULL CHECK(score BETWEEN 0 AND 3), submitted_at TEXT NOT NULL, elapsed_ms INTEGER NOT NULL CHECK(elapsed_ms>=0), invalidated_at TEXT,
    FOREIGN KEY(owner_id, language_profile_id) REFERENCES language_profiles(owner_id, id),
    FOREIGN KEY(owner_id, material_id) REFERENCES materials(owner_id, id)
  ) STRICT`,
  `CREATE INDEX catalog_quiz_history ON catalog_quiz_attempts(owner_id, language_profile_id, lesson_id, submitted_at DESC)`,
] as const;
