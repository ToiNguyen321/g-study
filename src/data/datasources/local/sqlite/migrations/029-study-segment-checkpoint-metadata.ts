import type { SqliteExecutor } from '../database';

const missingColumns = [
  ['created_at', 'started_at'],
  ['updated_at', 'ended_at'],
  ['last_checkpoint_at', 'ended_at'],
] as const;

/** The early analytics table stored verified bounds but omitted checkpoint metadata. */
export async function studySegmentCheckpointMetadataMigration(
  database: SqliteExecutor,
) {
  const { rows } = await database.execute('PRAGMA table_info(study_segments)');
  const columns = new Set(rows.map(row => row.name));
  for (const [column, verifiedBound] of missingColumns) {
    if (columns.has(column)) continue;
    await database.execute(
      `ALTER TABLE study_segments ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`,
    );
    await database.execute(
      `UPDATE study_segments SET ${column}=${verifiedBound}`,
    );
  }
}
