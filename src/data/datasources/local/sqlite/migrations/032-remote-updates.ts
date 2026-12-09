/** Device-local metadata and read state are reconstructible; F08 export enumerates user tables explicitly. */
export const remoteUpdatesMigration = [
  `CREATE TABLE remote_pack_stage (job_id TEXT NOT NULL,item_key TEXT NOT NULL,snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),PRIMARY KEY(job_id,item_key)) STRICT`,
  `CREATE TABLE remote_download_job (singleton INTEGER PRIMARY KEY CHECK(singleton=1),snapshot TEXT NOT NULL CHECK(json_valid(snapshot))) STRICT`,
  `CREATE TABLE remote_learning_items (kind TEXT NOT NULL CHECK(kind IN ('lesson','deck')),source_id TEXT NOT NULL,version INTEGER NOT NULL CHECK(version>0),sha256 TEXT NOT NULL,metadata TEXT NOT NULL CHECK(json_valid(metadata)),snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),snapshot_sha256 TEXT NOT NULL,valid INTEGER NOT NULL CHECK(valid IN (0,1)),PRIMARY KEY(kind,source_id,version)) STRICT`,
  `CREATE TABLE remote_update_cache (singleton INTEGER PRIMARY KEY CHECK(singleton=1), manifest_raw TEXT NOT NULL CHECK(json_valid(manifest_raw)), catalog_raw TEXT NOT NULL CHECK(json_valid(catalog_raw)), last_success TEXT NOT NULL) STRICT`,
  `CREATE TABLE remote_update_preferences (singleton INTEGER PRIMARY KEY CHECK(singleton=1), auto_check INTEGER NOT NULL DEFAULT 1 CHECK(auto_check IN (0,1))) STRICT`,
  `CREATE TABLE remote_update_notices (id TEXT PRIMARY KEY, payload TEXT NOT NULL CHECK(json_valid(payload)), read_at TEXT, dismissed_at TEXT) STRICT`,
];
