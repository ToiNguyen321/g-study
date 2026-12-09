/** Pending cleanup survives process death; never exported as learner data. */
export const userDataDeletionMigration = [
  'CREATE TABLE user_data_deletion (singleton INTEGER PRIMARY KEY CHECK(singleton=1)) STRICT',
] as const;
