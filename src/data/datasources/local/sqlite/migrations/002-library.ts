const uuid = `lower(
  hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' ||
  substr('89ab', 1 + abs(random() % 4), 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
)`;
const localRecord = `
  id TEXT NOT NULL PRIMARY KEY DEFAULT (${uuid}),
  owner_id TEXT NOT NULL REFERENCES local_profiles (id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
`;

export const libraryMigration = [
  `CREATE TABLE materials (
    ${localRecord},
    language_profile_id TEXT NOT NULL,
    title TEXT NOT NULL,
    source_text TEXT NOT NULL,
    source_url TEXT,
    tags TEXT NOT NULL CHECK (json_valid(tags) AND json_type(tags) = 'array'),
    search_title TEXT NOT NULL,
    search_tags TEXT NOT NULL,
    content_version INTEGER NOT NULL DEFAULT 1 CHECK (content_version >= 1),
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    UNIQUE (owner_id, id),
    FOREIGN KEY (owner_id, language_profile_id)
      REFERENCES language_profiles (owner_id, id)
  ) STRICT`,
  `CREATE INDEX materials_library_order
    ON materials (owner_id, language_profile_id, archived, updated_at DESC, id DESC)
    WHERE deleted_at IS NULL`,
  `CREATE TABLE segments (
    ${localRecord},
    material_id TEXT NOT NULL,
    content_version INTEGER NOT NULL CHECK (content_version >= 1),
    order_index INTEGER NOT NULL CHECK (order_index >= 0),
    text TEXT NOT NULL CHECK (length(text) > 0),
    start_offset INTEGER NOT NULL CHECK (start_offset >= 0),
    end_offset INTEGER NOT NULL CHECK (end_offset > start_offset),
    UNIQUE (owner_id, material_id, content_version, order_index),
    UNIQUE (owner_id, material_id, content_version, id),
    FOREIGN KEY (owner_id, material_id) REFERENCES materials (owner_id, id)
  ) STRICT`,
  `CREATE TABLE reading_progress (
    ${localRecord},
    material_id TEXT NOT NULL UNIQUE,
    content_version INTEGER NOT NULL,
    segment_id TEXT NOT NULL,
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id)
  ) STRICT`,
] as const;
