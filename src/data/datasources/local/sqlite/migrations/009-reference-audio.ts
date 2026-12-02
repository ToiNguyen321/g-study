export const referenceAudioMigration = [
  `CREATE TABLE audio_assets (
    id TEXT NOT NULL PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES local_profiles(id),
    material_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    content_version INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind = 'reference'),
    mime_type TEXT NOT NULL CHECK (mime_type = 'audio/wav'),
    relative_path TEXT NOT NULL,
    byte_length INTEGER NOT NULL CHECK (byte_length > 0),
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    status TEXT NOT NULL CHECK (status IN ('ready','missing')),
    text_hash TEXT NOT NULL CHECK (length(text_hash) = 64),
    cache_key TEXT NOT NULL CHECK (length(cache_key) = 64),
    locale TEXT NOT NULL,
    voice TEXT NOT NULL,
    model TEXT NOT NULL,
    checksum TEXT NOT NULL CHECK (length(checksum) = 64),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX audio_assets_current_cache ON audio_assets(owner_id, cache_key)
   WHERE deleted_at IS NULL`,
] as const;
