/** Device-local metadata is deliberately excluded from backup snapshots. */
export const dictionaryRegistryMigration = [
  'CREATE TABLE dictionary_registry (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), pack_id TEXT NOT NULL, version TEXT NOT NULL, filename TEXT NOT NULL, sha256 TEXT NOT NULL) STRICT',
] as const;
