import type { SqliteExecutor } from '../database';

/** Early schema-27 databases can lack the Reader version column. Preserve their checkpoints. */
export async function studySegmentContentVersionMigration(
  database: SqliteExecutor,
) {
  const { rows } = await database.execute('PRAGMA table_info(study_segments)');
  if (rows.some(row => row.name === 'content_version')) return;

  // Earlier segments have no version evidence. Keep them visible without a Resume link.
  await database.execute(
    'ALTER TABLE study_segments ADD COLUMN content_version INTEGER CHECK(content_version IS NULL OR content_version > 0)',
  );
}
