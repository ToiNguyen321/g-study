export const readerMigration = [
  `ALTER TABLE app_settings ADD COLUMN reading_font_size INTEGER NOT NULL DEFAULT 18
   CHECK (reading_font_size IN (16, 18, 20, 22))`,
  `CREATE TABLE annotations (
    id TEXT NOT NULL PRIMARY KEY DEFAULT (lower(
      hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
      substr(hex(randomblob(2)), 2) || '-' ||
      substr('89ab', 1 + abs(random() % 4), 1) ||
      substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
    )),
    owner_id TEXT NOT NULL REFERENCES local_profiles (id),
    material_id TEXT NOT NULL,
    content_version INTEGER NOT NULL CHECK (content_version >= 1),
    segment_id TEXT NOT NULL,
    start_offset INTEGER NOT NULL CHECK (start_offset >= 0),
    end_offset INTEGER NOT NULL CHECK (end_offset > start_offset),
    selected_text TEXT NOT NULL CHECK (length(selected_text) > 0),
    kind TEXT NOT NULL CHECK (kind IN ('highlight', 'note')),
    note TEXT CHECK ((kind = 'note' AND note IS NOT NULL AND length(note) > 0)
      OR (kind = 'highlight' AND note IS NULL)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id)
  ) STRICT`,
  `CREATE INDEX annotations_reader ON annotations
    (owner_id, material_id, content_version, segment_id, start_offset, end_offset, id)
    WHERE deleted_at IS NULL`,
] as const;
