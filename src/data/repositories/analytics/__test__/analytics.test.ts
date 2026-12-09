import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteTranslationRepository } from '@/data/repositories/translation/sqlite-translation-repository';
import { createLocalApp } from '@/di/local-app';
import { createSqliteAnalyticsRepository } from '../sqlite-analytics-repository';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';

test('fresh migration, scoped checkpoints, duplicate retry, goal and backup roundtrip preserve verified time', async () => {
  const connection = openTestDatabase();
  const now = () => new Date('2026-12-07T12:00:00Z');
  try {
    const app = createLocalApp(async () => connection.database, now);
    const workspace = await app.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    const scope = {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    };
    const repo = createSqliteAnalyticsRepository(
      connection.database,
      scope,
      now,
    );
    expect((await repo.preferences()).dailyMinutes).toBe(20);
    await repo.setGoal(30);
    await expect(repo.setGoal(4)).rejects.toThrow();
    const segment = {
      ...scope,
      id: 'segment',
      activity: 'reading' as const,
      materialId: null,
      startedAt: '2026-12-07T11:00:00Z',
      endedAt: '2026-12-07T11:01:00Z',
      activeDurationMs: 60000,
      revision: 1,
    };
    await repo.saveSegment(segment);
    await repo.saveSegment(segment);
    expect((await repo.summary(7)).totalDurationMs).toBe(60000);
    expect((await repo.summary(7)).activeDays).toBe(1);
    const backup = createSqliteBackupRepository(connection.database);
    const snapshot = await backup.readSnapshot();
    if (snapshot.kind === 'left') throw snapshot.error;
    expect(snapshot.value.studySegments).toHaveLength(1);
    const archiveService = app.backup({
      readAudio: async () => ({ kind: 'left', error: { code: 'storage' } }),
      writeAudio: async () => ({ kind: 'right', value: undefined }),
      removeAudio: async () => ({ kind: 'right', value: undefined }),
      exportArchive: async () => ({ kind: 'right', value: false }),
      pickArchive: async () => ({ kind: 'right', value: null }),
    });
    const archive = await archiveService.buildArchiveBytes(false);
    if (archive.kind === 'left') throw archive.error;
    expect(archiveService.inspectArchiveBytes(archive.value.bytes).kind).toBe(
      'right',
    );
    expect((await backup.restoreSnapshot(snapshot.value)).kind).toBe('right');
    expect((await repo.summary(7)).preferences.dailyMinutes).toBe(30);
    expect((await repo.summary(7)).totalDurationMs).toBe(60000);
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
  }
});

test('cross-midnight duration uses local days and keyset history stays bounded without duplicating checkpoints', async () => {
  const connection = openTestDatabase();
  const end = new Date(2026, 2, 9, 1);
  const now = () => end;
  try {
    const app = createLocalApp(async () => connection.database, now);
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    const scope = {
      ownerId: w.value.profile.id,
      languageProfileId: w.value.languageProfile.id,
    };
    const repo = app.analytics(scope);
    const from = new Date(2026, 2, 8, 0);
    const to = new Date(2026, 2, 9, 0);
    await repo.saveSegment({
      ...scope,
      id: 'dst',
      activity: 'reading',
      materialId: null,
      startedAt: from.toISOString(),
      endedAt: to.toISOString(),
      activeDurationMs: to.getTime() - from.getTime(),
      revision: 1,
    });
    const summary = await repo.summary(7);
    expect(summary.totalDurationMs).toBe(to.getTime() - from.getTime());
    expect(summary.days.find(d => d.day === '2026-03-08')?.durationMs).toBe(
      summary.totalDurationMs,
    );
    for (let index = 0; index < 35; index++) {
      const start = new Date(to.getTime() + index * 1000);
      const finish = new Date(start.getTime() + 1000);
      await repo.saveSegment({
        ...scope,
        id: `page-${String(index).padStart(2, '0')}`,
        activity: 'listening',
        materialId: null,
        startedAt: start.toISOString(),
        endedAt: finish.toISOString(),
        activeDurationMs: 1000,
        revision: 1,
      });
    }
    const page1 = await repo.history(null, 'listening', null, 7);
    expect(page1).toHaveLength(30);
    const last = page1[29];
    const page2 = await repo.history(
      { at: last.at, id: last.id },
      'listening',
      null,
      7,
    );
    expect(page2).toHaveLength(5);
    expect(new Set([...page1, ...page2].map(r => r.id)).size).toBe(35);
  } finally {
    connection.close();
  }
});

test('practice ratings and Undo are distinct from scheduled logs; duplicate word import does not inflate new words', async () => {
  const connection = openTestDatabase();
  const now = () => new Date('2026-12-07T12:00:00Z');
  try {
    const app = createLocalApp(async () => connection.database, now);
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    const scope = {
      ownerId: w.value.profile.id,
      languageProfileId: w.value.languageProfile.id,
    };
    const imported = await app.importVocabulary(scope, 'vi', [
      { term: 'habit', meaning: 'thói quen' },
    ]);
    if (imported.kind === 'left') throw imported.error;
    await app.importVocabulary(scope, 'vi', [
      { term: 'habit', meaning: 'thói quen' },
    ]);
    const repo = app.analytics(scope);
    expect((await repo.summary(7)).newWords).toBe(1);
    const study = app.study(scope);
    const session = await study.start({
      mode: 'practice',
      reveal: 'quick',
      direction: 'targetToExplanation',
      filter: 'all',
      limit: 1,
    });
    if (session.kind === 'left') throw session.error;
    const card = session.value.current!;
    const rated = await study.rate(
      session.value.session.id,
      card.id,
      card.card.revision,
      'good',
      false,
    );
    if (rated.kind === 'left') throw rated.error;
    const summary = await repo.summary(7);
    expect(summary.freeRatings).toBe(1);
    expect(summary.scheduledRatings).toBe(0);
    expect(summary.ratings.good).toBe(1);
    const undo = await study.undo(session.value.session.id);
    if (undo.kind === 'left') throw undo.error;
    expect((await repo.summary(7)).freeRatings).toBe(0);
    expect((await repo.summary(7)).ratings.good).toBe(0);
  } finally {
    connection.close();
  }
});

/** Reconstruct schema 31 before lowering user_version; T30 tables cannot exist in a historical fixture. */
async function removeRemoteTablesForLegacyFixture(
  database: Parameters<typeof migrateLocalDatabase>[0],
) {
  for (const table of [
    'daily_english_snapshots',
    'daily_english_preferences',
    'daily_english_cache',
    'remote_pack_stage',
    'remote_download_job',
    'remote_learning_items',
    'user_data_deletion',
    'remote_app_update_policy',
    'remote_update_cache',
    'remote_update_preferences',
    'remote_update_notices',
  ])
    await database.execute(`DROP TABLE ${table}`);
}

test('migration 27 rollback preserves schema 26 and retry succeeds without losing the owner', async () => {
  const connection = openTestDatabase();
  try {
    const app = createLocalApp(
      async () => connection.database,
      () => new Date('2026-12-07T12:00:00Z'),
    );
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    await connection.database.execute('DROP TABLE study_segments');
    await connection.database.execute('DROP TABLE study_preferences');
    // Reconstruct the historical Assessment schema too; lowering user_version
    // on a current database otherwise makes migration 31 add existing columns.
    await connection.database.execute(
      'DROP INDEX assessments_pronunciation_job',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_details',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_job_id',
    );
    await removeRemoteTablesForLegacyFixture(connection.database);
    await connection.database.execute('PRAGMA user_version=26');
    await connection.database.execute(
      'CREATE TABLE study_segments(conflict TEXT)',
    );

    await expect(migrateLocalDatabase(connection.database)).rejects.toThrow();
    expect(
      (await connection.database.execute('PRAGMA user_version')).rows,
    ).toEqual([{ user_version: 26 }]);
    expect(
      (
        await connection.database.execute(
          "SELECT name FROM sqlite_master WHERE name='study_preferences'",
        )
      ).rows,
    ).toHaveLength(0);
    await connection.database.execute('DROP TABLE study_segments');
    await migrateLocalDatabase(connection.database);
    expect(
      (await connection.database.execute('PRAGMA user_version')).rows,
    ).toEqual([{ user_version: 37 }]);
    expect(
      (await connection.database.execute('SELECT id FROM local_profiles')).rows,
    ).toEqual([{ id: w.value.profile.id }]);
  } finally {
    connection.close();
  }
});

test('migration 28 restores History on early schema 27 without rewriting existing study checkpoints', async () => {
  const connection = openTestDatabase();
  const now = () => new Date(2026, 9, 4, 12);
  try {
    const app = createLocalApp(async () => connection.database, now);
    const workspace = await app.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    const scope = {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    };
    const repo = app.analytics(scope);
    const start = new Date(2026, 9, 2, 9);
    const end = new Date(start.getTime() + 120000);
    await repo.saveSegment({
      ...scope,
      id: 'existing-checkpoint',
      activity: 'reading',
      materialId: null,
      startedAt: start.toISOString(),
      endedAt: end.toISOString(),
      activeDurationMs: 120000,
      revision: 1,
    });
    await connection.database.execute(
      'ALTER TABLE study_segments DROP COLUMN content_version',
    );
    await connection.database.execute('DROP INDEX study_segments_attempt');
    await connection.database.execute(
      'ALTER TABLE study_segments DROP COLUMN attempt_id',
    );
    // Reconstruct the historical Assessment schema too; lowering user_version
    // on a current database otherwise makes migration 31 add existing columns.
    await connection.database.execute(
      'DROP INDEX assessments_pronunciation_job',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_details',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_job_id',
    );
    await removeRemoteTablesForLegacyFixture(connection.database);
    await connection.database.execute('PRAGMA user_version = 27');

    await expect(repo.history(null, 'dictation', null, 7)).rejects.toThrow(
      'content_version',
    );
    await migrateLocalDatabase(connection.database);

    expect(await repo.history(null, 'dictation', null, 7)).toEqual([]);
    expect(await repo.history(null, null, '2026-10-02', 7)).toEqual([
      expect.objectContaining({
        id: 'existing-checkpoint',
        durationMs: 120000,
        source: undefined,
      }),
    ]);
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
    expect(
      (await connection.database.execute('PRAGMA user_version')).rows,
    ).toEqual([{ user_version: 37 }]);
  } finally {
    connection.close();
  }
});

test('migration 29 restores checkpoint writes on the early simulator schema', async () => {
  const connection = openTestDatabase();
  try {
    const now = () => new Date(2026, 11, 7, 12);
    const app = createLocalApp(async () => connection.database, now);
    const workspace = await app.initialize();
    if (workspace.kind === 'left') throw workspace.error;
    const scope = {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    };
    const repo = app.analytics(scope);
    const segment = {
      ...scope,
      id: 'early-segment',
      activity: 'reading' as const,
      materialId: null,
      startedAt: new Date(now().getTime() - 120000).toISOString(),
      endedAt: new Date(now().getTime() - 60000).toISOString(),
      activeDurationMs: 60000,
      revision: 1,
    };
    await repo.saveSegment(segment);
    for (const column of ['created_at', 'updated_at', 'last_checkpoint_at']) {
      await connection.database.execute(
        `ALTER TABLE study_segments DROP COLUMN ${column}`,
      );
    }
    await connection.database.execute('DROP INDEX study_segments_attempt');
    await connection.database.execute(
      'ALTER TABLE study_segments DROP COLUMN attempt_id',
    );
    await connection.database.execute(
      'DROP INDEX assessments_pronunciation_job',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_details',
    );
    await connection.database.execute(
      'ALTER TABLE assessments DROP COLUMN pronunciation_job_id',
    );
    await removeRemoteTablesForLegacyFixture(connection.database);
    await connection.database.execute('PRAGMA user_version = 28');
    await expect(
      repo.saveSegment({ ...segment, id: 'new-segment' }),
    ).rejects.toThrow('created_at');
    await migrateLocalDatabase(connection.database);
    expect(
      (
        await connection.database.execute(
          'SELECT created_at, updated_at, last_checkpoint_at FROM study_segments',
        )
      ).rows,
    ).toEqual([
      {
        created_at: segment.startedAt,
        updated_at: segment.endedAt,
        last_checkpoint_at: segment.endedAt,
      },
    ]);
    await repo.saveSegment({
      ...segment,
      revision: 2,
      endedAt: now().toISOString(),
      activeDurationMs: 120000,
    });
    expect((await repo.home()).week.at(-1)?.durationMs).toBe(120000);
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    connection.close();
  }
});

test('latest assessment per attempt wins, null scores remain unscored and incompatible methods stay separate', async () => {
  const connection = openTestDatabase();
  let timestamp = Date.parse('2026-12-07T12:00:00Z');
  const now = () => new Date(timestamp);
  try {
    const app = createLocalApp(async () => connection.database, now);
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    const scope = {
      ownerId: w.value.profile.id,
      languageProfileId: w.value.languageProfile.id,
    };
    const saved = await app.library(scope).save(
      {
        title: 'Weather',
        sourceText: 'It rains. We walk. I learn.',
        tags: [],
      },
      null,
    );
    if (saved.kind === 'left') throw saved.error;
    const read = await app.reader(scope).read(saved.value.id);
    if (read.kind === 'left') throw read.error;
    const translations = createSqliteTranslationRepository(
      connection.database,
      scope,
      now,
    );
    const ids: string[] = [];
    for (const segment of read.value.segments) {
      const draft = await translations.open(
        {
          materialId: saved.value.id,
          segmentId: segment.id,
          contentVersion: saved.value.contentVersion,
        },
        { sourceLanguage: 'en', targetLanguage: 'vi' },
        'forward',
        true,
      );
      if (draft.kind === 'left') throw draft.error;
      const submitted = await translations.writeAttempt(
        draft.value,
        'Một câu trả lời',
        true,
      );
      if (submitted.kind === 'left') throw submitted.error;
      ids.push(submitted.value.id);
    }
    const analytics = app.analytics(scope);
    const endedAt = now().toISOString();
    const startedAt = new Date(now().getTime() - 60000).toISOString();
    await analytics.saveSegment({
      ...scope,
      id: 'measured-attempt',
      activity: 'translation',
      materialId: saved.value.id,
      attemptId: ids[0],
      startedAt,
      endedAt,
      activeDurationMs: 60000,
      revision: 1,
    });
    await analytics.saveSegment({
      ...scope,
      id: 'unlinked-speaking',
      activity: 'speaking',
      materialId: saved.value.id,
      startedAt,
      endedAt,
      activeDurationMs: 60000,
      revision: 1,
    });
    const history = await analytics.history(null, null, null, 7);
    expect(history).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: ids[0],
          attemptId: ids[0],
          durationMs: 60000,
        }),
        expect.objectContaining({
          id: 'unlinked-speaking',
          attemptId: null,
          durationMs: 60000,
        }),
      ]),
    );
    expect(history.some(item => item.id === 'measured-attempt')).toBe(false);
    async function assess(
      id: string,
      score: number,
      model: string,
      type: 'grammar' | 'spelling',
    ) {
      timestamp += 1000;
      const result = await translations.appendAssessment(id, {
        task: 'assessTranslation',
        source: 'provider',
        metadata: {
          provider: 'gemini',
          model,
          promptVersion: 'test',
          schemaVersion: 1,
        },
        output: {
          summary: 'Test',
          score,
          metrics: {},
          errors: [
            {
              type,
              original: 'x',
              correction: 'y',
              explanation: 'Test',
              severity: 'low',
            },
          ],
          suggestions: [],
        },
      });
      if (result.kind === 'left') throw result.error;
    }
    await assess(ids[0], 20, 'model-a', 'spelling');
    await assess(ids[0], 80, 'model-a', 'grammar');
    await assess(ids[1], 60, 'model-b', 'grammar');
    const result = await app.analytics(scope).summary(7);
    const skill = result.skills.find(s => s.activity === 'translation')!;
    expect(skill.submitted).toBe(3);
    expect(skill.scored).toBe(2);
    expect(skill.meanScore).toBeNull();
    expect(skill.series.map(s => s.meanScore).sort()).toEqual([60, 80]);
    expect(result.errorGroups.some(g => g.type === 'spelling')).toBe(false);
    expect(result.errorGroups.find(g => g.type === 'grammar')?.count).toBe(2);
  } finally {
    connection.close();
  }
});

test('Home and Progress share daily totals; history refuses to open an edited reading version', async () => {
  const connection = openTestDatabase();
  const now = () => new Date('2026-12-07T12:00:00Z');
  try {
    const app = createLocalApp(async () => connection.database, now);
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    const scope = {
      ownerId: w.value.profile.id,
      languageProfileId: w.value.languageProfile.id,
    };
    const saved = await app
      .library(scope)
      .save(
        { title: 'Reading', sourceText: 'I learn English.', tags: [] },
        null,
      );
    if (saved.kind === 'left') throw saved.error;
    const repo = app.analytics(scope);
    await repo.saveSegment({
      ...scope,
      id: 'read-history',
      activity: 'reading',
      materialId: saved.value.id,
      contentVersion: saved.value.contentVersion,
      startedAt: '2026-12-07T11:00:00Z',
      endedAt: '2026-12-07T11:01:00Z',
      activeDurationMs: 60000,
      revision: 1,
    });
    const home = await repo.home();
    const progress = await repo.summary(7);
    expect(home.week.reduce((sum, day) => sum + day.durationMs, 0)).toBe(
      progress.totalDurationMs,
    );
    expect(home.today).toEqual(progress.today);
    expect(
      (await repo.history(null, 'reading', null, 7))[0].source?.contentVersion,
    ).toBe(saved.value.contentVersion);
    const edit = await app
      .library(scope)
      .save(
        { title: 'Reading', sourceText: 'The source has changed.', tags: [] },
        saved.value,
        true,
      );
    if (edit.kind === 'left') throw edit.error;
    expect(
      (await repo.history(null, 'reading', null, 7))[0].source,
    ).toBeUndefined();
  } finally {
    connection.close();
  }
});

test('10k measured segments aggregate into bounded Home/week/history output using the scope index', async () => {
  const connection = openTestDatabase();
  const now = () => new Date('2026-12-07T12:00:00Z');
  try {
    const app = createLocalApp(async () => connection.database, now);
    const w = await app.initialize();
    if (w.kind === 'left') throw w.error;
    const scope = {
      ownerId: w.value.profile.id,
      languageProfileId: w.value.languageProfile.id,
    };
    await connection.database.execute(
      `WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<10000) INSERT INTO study_segments(id,owner_id,language_profile_id,activity,material_id,content_version,started_at,ended_at,active_duration_ms,revision,created_at,updated_at,last_checkpoint_at) SELECT 'fixture-'||x,?,?,'reading',NULL,NULL,strftime('%Y-%m-%dT%H:%M:%fZ',?,'-'||x||' minutes'),strftime('%Y-%m-%dT%H:%M:%fZ',?,'-'||x||' minutes','+1 second'),1000,1,strftime('%Y-%m-%dT%H:%M:%fZ',?,'-'||x||' minutes'),strftime('%Y-%m-%dT%H:%M:%fZ',?,'-'||x||' minutes','+1 second'),strftime('%Y-%m-%dT%H:%M:%fZ',?,'-'||x||' minutes','+1 second') FROM n`,
      [
        scope.ownerId,
        scope.languageProfileId,
        ...Array(5).fill(now().toISOString()),
      ],
    );
    const repo = app.analytics(scope);
    const home = await repo.home();
    expect(home.week).toHaveLength(7);
    expect(await repo.history(null, null, null, 7)).toHaveLength(30);
    const plans = await connection.database.execute(
      'EXPLAIN QUERY PLAN SELECT id FROM study_segments WHERE owner_id=? AND language_profile_id=? AND started_at<=?',
      [scope.ownerId, scope.languageProfileId, now().toISOString()],
    );
    expect(
      plans.rows.some(row =>
        String(row.detail).includes('study_segments_period'),
      ),
    ).toBe(true);
  } finally {
    connection.close();
  }
});
