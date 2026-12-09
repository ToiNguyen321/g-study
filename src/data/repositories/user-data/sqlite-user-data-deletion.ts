import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { studyDataDeleteOrder } from '@/data/datasources/local/sqlite/maintenance/study-data';
import type { UserDataDeletionRepository } from '@/domain/user-data/deletion';

/** Deletes all local learner scopes, preserving only installed resources and nonpersonal metadata/policy. Never drops the DB or disables foreign keys. */
export function createUserDataDeletionRepository(
  db: SqliteDatabase,
): UserDataDeletionRepository {
  return {
    async pending() {
      return (
        (await db.execute('SELECT singleton FROM user_data_deletion')).rows
          .length !== 0
      );
    },
    async begin() {
      await db.transaction(async tx => {
        if (
          (await tx.execute('SELECT singleton FROM user_data_deletion')).rows
            .length
        )
          return;
        await tx.execute('INSERT INTO user_data_deletion(singleton) VALUES(1)');
        for (const table of [
          'offline_tts_items',
          'offline_tts_clip_bindings',
          'offline_tts_assets',
          'offline_tts_jobs',
          'offline_tts_settings',
          'offline_tts_garbage',
          'ai_cache',
          'vocabulary_import_receipts',
          'remote_pack_stage',
          'remote_download_job',
          'remote_update_preferences',
          'remote_update_notices',
        ] as const) {
          await tx.execute(`DELETE FROM ${table}`);
        }
        for (const table of studyDataDeleteOrder)
          await tx.execute(`DELETE FROM ${table}`);
        await tx.execute(
          'UPDATE bootstrap_state SET fresh_install=1 WHERE singleton=1',
        );
      });
    },
    async complete() {
      await db.execute('DELETE FROM user_data_deletion');
    },
  };
}
