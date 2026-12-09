import type { SqliteExecutor } from '../database';

/** Early schema-33 installs did not have rotation. Upgrade them without rebuilding preferences or immutable dated snapshots; current schema-33 installs are already compatible. */
export async function dailyEnglishRotationMigration(tx: SqliteExecutor) {
  const { rows } = await tx.execute(
    'PRAGMA table_info(daily_english_preferences)',
  );
  if (!rows.some(column => column.name === 'rotation')) {
    await tx.execute(
      "ALTER TABLE daily_english_preferences ADD COLUMN rotation TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(rotation))",
    );
  }
}
