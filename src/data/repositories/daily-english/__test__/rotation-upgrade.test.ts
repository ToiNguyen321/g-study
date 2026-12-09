import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createDailyEnglish } from '@/domain/daily-english/service';
import { parseDailyPack } from '@/domain/daily-english/content';
import bundled from '../bundled.json';
import { createDailyRepository } from '../repository';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';

test.each([false, true])(
  'upgrade schema 33 (rotation present=%s) preserves preferences and today, and selects the next offline sentence',
  async hasRotation => {
    const db = openTestDatabase();
    try {
      await migrateLocalDatabase(db.database);
      let date = new Date(2026, 11, 9, 12);
      const initialized = await createSqliteLocalProfileRepository(
        db.database,
        () => date,
      ).initialize();
      if (initialized.kind === 'left') throw initialized.error;
      const scope = {
        ownerId: initialized.value.profile.id,
        languageProfileId: initialized.value.languageProfile.id,
      };
      const service = createDailyEnglish(
        createDailyRepository(db.database),
        parseDailyPack(JSON.stringify(bundled)),
        async () => {
          throw new Error('offline');
        },
        () => date,
      );
      await service.setPreferences(scope, {
        showTranslation: false,
        enabled: false,
      });
      const today = await service.read(scope, 'A2');
      const original = await db.database.execute(
        'SELECT * FROM daily_english_snapshots',
      );
      if (!hasRotation)
        await db.database.execute(
          'ALTER TABLE daily_english_preferences DROP COLUMN rotation',
        );
      // Reconstruct schema 33 before replaying later migrations; presentation did not exist then.
      await db.database.execute(
        'ALTER TABLE remote_update_notices DROP COLUMN presented_at',
      );
      await db.database.execute('DROP TABLE user_data_deletion');
      await db.database.execute('DROP TABLE remote_app_update_policy');
      await db.database.execute('PRAGMA user_version=33');
      if (!hasRotation)
        await expect(service.read(scope, 'A2')).rejects.toThrow();
      await migrateLocalDatabase(db.database);
      expect((await db.database.execute('PRAGMA user_version')).rows).toEqual([
        { user_version: 37 },
      ]);
      expect(
        await db.database.execute('SELECT * FROM daily_english_snapshots'),
      ).toEqual(original);
      const reopened = await service.read(scope, 'C1');
      expect(reopened.snapshot).toEqual(today.snapshot);
      expect(reopened.preferences).toEqual({
        enabled: false,
        showTranslation: false,
      });
      date = new Date(2026, 11, 10, 12);
      expect((await service.read(scope, 'A2')).snapshot?.id).not.toBe(
        today.snapshot?.id,
      );
      await migrateLocalDatabase(db.database);
      expect((await service.read(scope, 'A2')).snapshot?.localDate).toBe(
        '2026-12-10',
      );
    } finally {
      db.close();
    }
  },
);
