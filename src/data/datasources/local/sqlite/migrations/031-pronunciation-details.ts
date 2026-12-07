/** Nullable acoustic evidence never rewrites legacy assessments. The pair constraint
 * and partial unique index arbitrate racing retries without changing submitted attempts.
 */
export const pronunciationDetailsMigration = [
  'ALTER TABLE assessments ADD COLUMN pronunciation_job_id TEXT',
  `ALTER TABLE assessments ADD COLUMN pronunciation_details TEXT
    CHECK ((pronunciation_details IS NULL) = (pronunciation_job_id IS NULL))
    CHECK (pronunciation_details IS NULL OR
      (length(CAST(pronunciation_details AS BLOB)) <= 131072 AND json_valid(pronunciation_details)))`,
  `CREATE UNIQUE INDEX assessments_pronunciation_job
    ON assessments(owner_id, attempt_id, pronunciation_job_id)
    WHERE pronunciation_job_id IS NOT NULL`,
] as const;
