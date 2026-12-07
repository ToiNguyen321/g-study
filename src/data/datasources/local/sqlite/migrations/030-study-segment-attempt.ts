/** Optional attempt references distinguish directly measured exercises from unlinked study time. */
export const studySegmentAttemptMigration = [
  'ALTER TABLE study_segments ADD COLUMN attempt_id TEXT',
  'CREATE INDEX study_segments_attempt ON study_segments(owner_id, language_profile_id, attempt_id) WHERE attempt_id IS NOT NULL',
] as const;
