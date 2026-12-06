/** Records install origin before profile creation, including interrupted first boots. */
export const bootstrapStateMigration = [
  'CREATE TABLE bootstrap_state (singleton INTEGER PRIMARY KEY CHECK(singleton = 1), fresh_install INTEGER NOT NULL CHECK(fresh_install IN (0, 1))) STRICT',
] as const;
