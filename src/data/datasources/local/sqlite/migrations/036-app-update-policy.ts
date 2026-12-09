/** Device-local enforcement survives process death and content-cache failures; never exported as learner data. */
export const appUpdatePolicyMigration = [
  `CREATE TABLE remote_app_update_policy (singleton INTEGER PRIMARY KEY CHECK(singleton=1), manifest_raw TEXT NOT NULL CHECK(json_valid(manifest_raw))) STRICT`,
];
