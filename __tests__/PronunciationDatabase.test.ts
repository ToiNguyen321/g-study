import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import { createSqlitePronunciation } from '@/data/repositories/speaking/sqlite-pronunciation';
import { createSqliteBackupRepository } from '@/data/repositories/backup/sqlite-backup-repository';
import type { RecordingDevice } from '@/domain/services/recording-ports';
import { normalizePronunciationBackup } from '@/domain/use-cases/pronunciation/backup';
import { openTestDatabase } from '../test-utils/open-test-database';
import { pronunciationDetails } from '../test-utils/pronunciation';

function value<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') throw result.error;
  return result.value;
}
test('submitted audio → append/retry → backup/restore preserves acoustic history; cancel/stale never append', async () => {
  const { database, close } = openTestDatabase();
  const now = () => new Date('2026-12-07T10:00:00Z');
  try {
    const app = createLocalApp(async () => database, now);
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = app.library(scope);
    const material = value(
      await library.save(
        { title: 'Pronunciation', sourceText: 'Hello there.', tags: [] },
        null,
      ),
    );
    const segment = value(await app.reader(scope).read(material.id))
      .segments[0];
    const location = {
      materialId: material.id,
      segmentId: segment.id,
      contentVersion: 1,
    };
    const asset = {
      fileId: '00000000-0000-4000-8000-000000000001',
      checksum: 'a'.repeat(64),
      byteLength: 4,
      durationMs: 1400,
    };
    const device: RecordingDevice = {
      requestPermission: async () => ({ kind: 'right', value: undefined }),
      start: async () => ({ kind: 'right', value: undefined }),
      state: async () => ({
        kind: 'right',
        value: { durationMs: 1400, finished: true },
      }),
      finish: async () => ({ kind: 'right', value: asset }),
      cancel: async () => {},
      matches: async () => ({ kind: 'right', value: true }),
      remove: async () => ({ kind: 'right', value: undefined }),
    };
    value(
      await app
        .recording(scope, device)
        .finish(location, 'take', null, new AbortController().signal),
    );
    const speaking = app.speaking(
      scope,
      'en-US',
      async () => ({ kind: 'left', error: { code: 'missing' } }),
      async () => null,
    );
    const attempt = value(
      await speaking.submit(location, asset.fileId, 'readAloud'),
    );
    const repository = createSqlitePronunciation(database, scope, now);
    const input = {
      attempt,
      jobId: '00000000-0000-4000-8000-000000000002',
      summary: 'Synthetic assessment',
      details: pronunciationDetails(),
    };
    input.details.words[0].phones[0].kind = 'substitution';
    input.details.words[0].phones[0].observed = 's';
    const first = value(await repository.append(input, () => true));
    expect(value(await repository.append(input, () => true)).id).toBe(first.id);
    expect(
      await repository.append(
        { ...input, summary: 'Changed payload' },
        () => true,
      ),
    ).toEqual({ kind: 'left', error: { code: 'conflict' } });
    expect(
      await repository.append(
        { ...input, jobId: '00000000-0000-4000-8000-000000000003' },
        () => false,
      ),
    ).toEqual({ kind: 'left', error: { code: 'cancelled' } });
    const mistakes = app.mistakes(scope);
    const savedMistake = value(await mistakes.saveFromAssessment(first.id, 0));
    expect(value(await mistakes.saveFromAssessment(first.id, 0)).id).toBe(
      savedMistake.id,
    );
    expect(savedMistake).toMatchObject({
      type: 'pronunciation',
      original: 'Hello',
      correction: '/h/',
      canRetry: true,
    });
    expect(
      (await database.execute('SELECT id FROM review_logs')).rows,
    ).toHaveLength(0);
    const initialSkill = (await app.analytics(scope).summary(7)).skills.find(
      skill => skill.activity === 'speaking',
    );
    expect(initialSkill).toMatchObject({
      submitted: 1,
      scored: 1,
      meanScore: 80,
      metric: 'offlinePronunciation',
    });
    // A legacy assessment for the same attempt must remain a separate score
    // series and must not double the number of assessed speaking attempts.
    await database.execute(
      `INSERT INTO assessments (owner_id,attempt_id,created_at,provider,model,prompt_version,schema_version,summary,score,metrics,errors,suggestions)
      VALUES (?,?,?,'gemini','test-gemini','speaking-1',1,'Legacy',90,'{}','[]','[]')`,
      [scope.ownerId, attempt.id, now().toISOString()],
    );
    const mixed = (await app.analytics(scope).summary(7)).skills.find(
      skill => skill.activity === 'speaking',
    );
    expect(mixed).toMatchObject({ submitted: 1, scored: 1, meanScore: null });
    expect(mixed?.series).toHaveLength(2);
    const backup = createSqliteBackupRepository(database);
    const snapshot = value(await backup.readSnapshot());
    expect(normalizePronunciationBackup(snapshot, 22, scope.ownerId).kind).toBe(
      'right',
    );
    value(await backup.restoreSnapshot(snapshot));
    expect(value(await repository.list(attempt.id))).toEqual([first]);
    expect(value(await mistakes.get(savedMistake.id)).explanation).toBe(
      savedMistake.explanation,
    );
    value(
      await library.save(
        { title: material.title, tags: [], sourceText: 'Changed text.' },
        material,
        true,
      ),
    );
    expect(
      await repository.append(
        { ...input, jobId: '00000000-0000-4000-8000-000000000004' },
        () => true,
      ),
    ).toEqual({ kind: 'left', error: { code: 'stale' } });
    expect(value(await repository.list(attempt.id))).toEqual([first]);
    expect(value(await mistakes.get(savedMistake.id))).toMatchObject({
      canRetry: false,
      explanation: savedMistake.explanation,
    });
    expect(
      (await database.execute('SELECT id FROM assessments')).rows,
    ).toHaveLength(2);
  } finally {
    close();
  }
});
