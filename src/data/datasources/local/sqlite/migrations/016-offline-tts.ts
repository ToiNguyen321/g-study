export const offlineTtsMigration = [
  `CREATE TABLE offline_tts_settings (
    owner_id TEXT PRIMARY KEY REFERENCES local_profiles(id) ON DELETE CASCADE,
    model TEXT,
    voice TEXT NOT NULL
  ) STRICT`,
  `CREATE TABLE offline_tts_assets (
    owner_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE CASCADE,
    cache_key TEXT NOT NULL CHECK (length(cache_key) = 64),
    file_id TEXT NOT NULL UNIQUE,
    checksum TEXT NOT NULL CHECK (length(checksum) = 64),
    byte_length INTEGER NOT NULL CHECK (byte_length > 0),
    duration_ms INTEGER NOT NULL CHECK (duration_ms > 0),
    PRIMARY KEY (owner_id, cache_key)
  ) STRICT`,
  `CREATE TABLE offline_tts_garbage (
    file_id TEXT PRIMARY KEY
  ) STRICT`,
  `CREATE TRIGGER offline_tts_queue_file_removal AFTER DELETE ON offline_tts_assets
    BEGIN INSERT OR IGNORE INTO offline_tts_garbage VALUES (OLD.file_id); END`,
  `CREATE TABLE offline_tts_jobs (
    id INTEGER PRIMARY KEY,
    owner_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE CASCADE,
    material_id TEXT NOT NULL,
    content_version INTEGER NOT NULL CHECK (content_version > 0),
    model TEXT NOT NULL,
    voice TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN
      ('queued', 'running', 'paused', 'cancelled', 'interrupted', 'failed', 'completed')),
    active INTEGER NOT NULL CHECK (active IN (0, 1)),
    UNIQUE (id, owner_id),
    UNIQUE (owner_id, material_id, content_version, model, voice),
    FOREIGN KEY (owner_id, material_id) REFERENCES materials(owner_id, id) ON DELETE CASCADE
  ) STRICT`,
  `CREATE UNIQUE INDEX offline_tts_one_active_profile
    ON offline_tts_jobs (owner_id, material_id, content_version) WHERE active = 1`,
  `CREATE TABLE offline_tts_items (
    job_id INTEGER NOT NULL,
    owner_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    cache_key TEXT NOT NULL CHECK (length(cache_key) = 64),
    PRIMARY KEY (job_id, segment_id),
    FOREIGN KEY (job_id, owner_id) REFERENCES offline_tts_jobs(id, owner_id) ON DELETE CASCADE
  ) STRICT`,
  `CREATE INDEX offline_tts_item_asset ON offline_tts_items (owner_id, cache_key)`,
  `CREATE TABLE offline_tts_clip_bindings (
    owner_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('vocabulary', 'example', 'preview', 'sentence')),
    ref TEXT NOT NULL,
    cache_key TEXT NOT NULL CHECK (length(cache_key) = 64),
    PRIMARY KEY (owner_id, kind, ref, cache_key)
  ) STRICT`,
  `CREATE INDEX offline_tts_clip_asset ON offline_tts_clip_bindings (owner_id, cache_key)`,
] as const;
