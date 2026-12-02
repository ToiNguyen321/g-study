export const recordingMigration = [
  `ALTER TABLE audio_assets RENAME TO reference_audio_before_recording`,
  `CREATE TABLE audio_assets (
    id TEXT NOT NULL PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES local_profiles(id),
    material_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    content_version INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('reference', 'recording')),
    mime_type TEXT NOT NULL,
    relative_path TEXT NOT NULL,
    byte_length INTEGER NOT NULL CHECK (byte_length > 0),
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    status TEXT NOT NULL CHECK (status IN ('ready','missing')),
    text_hash TEXT CHECK (length(text_hash) = 64),
    cache_key TEXT CHECK (length(cache_key) = 64),
    locale TEXT,
    voice TEXT,
    model TEXT,
    checksum TEXT NOT NULL CHECK (length(checksum) = 64),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
    UNIQUE (owner_id, material_id, content_version, segment_id, id),
    CHECK ((kind = 'reference' AND mime_type = 'audio/wav' AND text_hash IS NOT NULL AND cache_key IS NOT NULL
            AND locale IS NOT NULL AND voice IS NOT NULL AND model IS NOT NULL)
        OR (kind = 'recording' AND mime_type = 'audio/mp4' AND text_hash IS NULL AND cache_key IS NULL
            AND locale IS NULL AND voice IS NULL AND model IS NULL)),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id)
  ) STRICT`,
  `INSERT INTO audio_assets (id, owner_id, material_id, segment_id, content_version, kind, mime_type, relative_path, byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at, deleted_at, revision)
    SELECT id, owner_id, material_id, segment_id, content_version, kind, mime_type, relative_path, byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at, deleted_at, revision FROM reference_audio_before_recording`,
  `DROP TABLE reference_audio_before_recording`,
  `CREATE UNIQUE INDEX audio_assets_current_cache ON audio_assets(owner_id, cache_key)
   WHERE deleted_at IS NULL`,
  `CREATE TABLE recording_drafts (
    owner_id TEXT NOT NULL,
    material_id TEXT NOT NULL,
    content_version INTEGER NOT NULL,
    segment_id TEXT NOT NULL,
    audio_asset_id TEXT NOT NULL,
    PRIMARY KEY (owner_id, material_id, content_version, segment_id),
    UNIQUE (audio_asset_id),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id, audio_asset_id)
      REFERENCES audio_assets (owner_id, material_id, content_version, segment_id, id)
  ) STRICT`,
] as const;
