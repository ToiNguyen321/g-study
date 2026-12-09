/** Scoped snapshots/preferences are backed up; the verified official pack remains device-local. */
export const dailyEnglishMigration = [
  `CREATE TABLE daily_english_cache (singleton INTEGER PRIMARY KEY CHECK(singleton=1),raw TEXT NOT NULL CHECK(json_valid(raw)),sha256 TEXT NOT NULL) STRICT`,
  `CREATE TABLE daily_english_preferences (owner_id TEXT NOT NULL,language_profile_id TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),show_translation INTEGER NOT NULL DEFAULT 1 CHECK(show_translation IN (0,1)),rotation TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(rotation)),PRIMARY KEY(owner_id,language_profile_id),FOREIGN KEY(owner_id) REFERENCES local_profiles(id),FOREIGN KEY(language_profile_id) REFERENCES language_profiles(id)) STRICT`,
  `CREATE TABLE daily_english_snapshots (owner_id TEXT NOT NULL,language_profile_id TEXT NOT NULL,local_date TEXT NOT NULL,snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),PRIMARY KEY(owner_id,language_profile_id,local_date),FOREIGN KEY(owner_id) REFERENCES local_profiles(id),FOREIGN KEY(language_profile_id) REFERENCES language_profiles(id)) STRICT`,
];
