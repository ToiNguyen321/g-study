import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { openSampleMaterial } from '@/data/repositories/material/sample-material';
import { openTestDatabase } from '../test-utils/open-test-database';

test('fresh onboarding persists and the sample is reused without overwriting edits or reseeding a deletion', async () => {
  const connection = openTestDatabase();
  try {
    const now = () => new Date('2026-12-05T00:00:00Z');
    await migrateLocalDatabase(connection.database);
    const profiles = createSqliteLocalProfileRepository(
      connection.database,
      now,
    );
    const workspace = await profiles.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    expect(workspace.value.settings.onboardingCompleted).toBe(false);
    const scope = {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    };
    const first = await openSampleMaterial(connection.database, scope, now);
    if (first.kind === 'left') throw first.error;
    await connection.database.execute(
      'UPDATE materials SET title = ? WHERE id = ?',
      ['Edited', first.value],
    );
    const again = await openSampleMaterial(connection.database, scope, now);
    expect(again).toEqual(first);
    expect(
      (
        await connection.database.execute(
          'SELECT title FROM materials WHERE id = ?',
          [first.value],
        )
      ).rows[0].title,
    ).toBe('Edited');
    await connection.database.execute(
      'UPDATE materials SET deleted_at = ? WHERE id = ?',
      [now().toISOString(), first.value],
    );
    expect(
      (await openSampleMaterial(connection.database, scope, now)).kind,
    ).toBe('left');
    expect(
      (
        await connection.database.execute(
          'SELECT count(*) AS count FROM materials',
        )
      ).rows[0].count,
    ).toBe(1);
    expect(
      (await profiles.completeOnboarding(workspace.value.settings)).kind,
    ).toBe('right');
    const reopened = await profiles.initialize();
    expect(
      reopened.kind === 'right' && reopened.value.settings.onboardingCompleted,
    ).toBe(true);
  } finally {
    connection.close();
  }
});
