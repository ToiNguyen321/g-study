export const aiCacheMigration = [
  `CREATE TABLE ai_cache (
    owner_id TEXT NOT NULL REFERENCES local_profiles(id),
    task TEXT NOT NULL CHECK (task IN ('explainVocabulary', 'translate')),
    cache_key TEXT NOT NULL CHECK (length(cache_key) = 64),
    schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
    payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object'),
    created_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, task, cache_key)
  ) STRICT`,
] as const;
