import type { ResultState } from '@/core/result-state';
import { createSqliteStudyRepository } from '@/data/repositories/review/sqlite-study-repository';
import { createLocalApp } from '@/di/local-app';
import { backupFailure } from '@/domain/entities/backup/backup';
import type { BackupMediaPort } from '@/domain/entities/backup/backup';
import type { StudyConfig } from '@/domain/entities/review/study';
import {
  decodeFsrsState,
  encodeFsrsState,
  previewFsrs,
  replayLegacyForFsrs,
  scheduleFsrs,
} from '@/domain/use-cases/review/fsrs';
import { formatReviewInterval } from '@/domain/use-cases/review/schedule';

import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>): T {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

const unusedMedia: BackupMediaPort = {
  readAudio: async () => backupFailure('storage'),
  writeAudio: async () => backupFailure('storage'),
  removeAudio: async () => backupFailure('storage'),
  exportArchive: async () => backupFailure('storage'),
  pickArchive: async () => backupFailure('storage'),
};

test('Reader cố định nguồn, luyện tự do Quick và hoàn tác mà không ghi lịch SRS', async () => {
  const connection = openTestDatabase();
  let date = new Date('2026-12-03T01:00:00.000Z');
  const clock = () => date;
  const app = createLocalApp(async () => connection.database, clock);
  try {
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = app.library(scope);
    const reader = app.reader(scope);
    const vocabulary = app.vocabulary(scope, 'vi');
    async function addArticle(title: string, term: string) {
      const material = value(
        await library.save(
          { title, sourceText: term + ' grows.', tags: [] },
          null,
        ),
      );
      const document = value(await reader.read(material.id));
      value(
        await vocabulary.save({
          word: { surfaceForm: term, type: 'word', personalNote: '' },
          sense: {
            kind: 'new',
            draft: {
              meaning: title,
              definition: '',
              example: '',
              exampleTranslation: '',
            },
          },
          source: {
            materialId: material.id,
            contentVersion: material.contentVersion,
            segmentId: document.segments[0].id,
            start: 0,
            end: term.length,
            text: term,
          },
        }),
      );
      return material;
    }
    const a = await addArticle('Thói quen', 'Habit');
    await addArticle('Kỹ năng', 'Skill');
    const study = app.study(scope);
    const config: StudyConfig = {
      materialId: a.id,
      mode: 'practice',
      reveal: 'quick',
      direction: 'targetToExplanation',
      filter: 'all',
      limit: null,
      shuffle: true,
    };
    expect(value(await study.preview(config)).eligible).toBe(1);
    expect(
      value(await study.preview({ ...config, materialId: undefined })).eligible,
    ).toBe(2);
    const first = value(await study.start(config));
    expect(first.session.shuffleSeed).toMatch(/^[a-f0-9]{16}$/);
    const attempt = first.current!;
    expect(attempt.intervalPreviews).toBeNull();
    expect(attempt.card.surfaceForm).toBe('Habit');
    expect(attempt.context).toBe('Habit grows.');
    const rated = value(
      await study.rate(
        first.session.id,
        attempt.id,
        attempt.card.revision,
        'again',
        false,
      ),
    );
    expect(rated).toMatchObject({
      reviewed: 1,
      forgotten: 1,
      waitingUntil: null,
      current: null,
    });
    expect(
      value(
        await study.rate(
          first.session.id,
          attempt.id,
          attempt.card.revision,
          'good',
          false,
        ),
      ).ratings.again,
    ).toBe(1);
    expect(value(await app.review(scope).logs(attempt.card.id))).toEqual([]);
    const undone = value(await study.undo(first.session.id));
    expect(undone.reviewed).toBe(0);
    expect(undone.current?.id).not.toBe(attempt.id);
    value(await study.pause(first.session.id));
    expect(value(await study.resume(first.session.id)).current?.id).toBe(
      undone.current?.id,
    );
    value(await study.end(first.session.id));

    const scheduled = value(
      await study.start({
        ...config,
        mode: 'scheduled',
        reveal: 'verified',
        filter: 'due_and_new',
      }),
    );
    const current = scheduled.current!;
    expect(current.intervalPreviews?.again).toEqual({
      unit: 'minutes',
      count: 10,
    });
    expect(
      await study.rate(
        scheduled.session.id,
        current.id,
        current.card.revision,
        'again',
        false,
      ),
    ).toMatchObject({ kind: 'left', error: { code: 'validation' } });
    const waiting = value(
      await study.rate(
        scheduled.session.id,
        current.id,
        current.card.revision,
        'again',
        true,
      ),
    );
    expect(waiting.current).toBeNull();
    expect(waiting.waitingUntil).toBe('2026-12-03T01:10:00.000Z');
    date = new Date('2026-12-03T01:10:00.000Z');
    expect(
      value(await study.resume(scheduled.session.id)).current?.requeued,
    ).toBe(true);
    const restored = value(await study.undo(scheduled.session.id));
    expect(restored.current?.card.dueAt).toBe(current.card.dueAt);
    expect(restored.current?.card.revision).toBeGreaterThan(
      current.card.revision,
    );
    expect(value(await app.review(scope).logs(current.card.id))).toEqual([]);
    expect(
      (await connection.database.execute('SELECT rating FROM review_logs'))
        .rows,
    ).toEqual([{ rating: 'again' }]);

    value(await study.pause(scheduled.session.id));
    const backup = app.backup(unusedMedia);
    const archive = value(await backup.buildArchiveBytes(false));
    const validated = value(backup.inspectArchiveBytes(archive.bytes));
    expect(validated.preview).toMatchObject({
      schemaVersion: 19,
      reviewLogsCount: 0,
    });
    expect(validated.data.reviewLogs).toHaveLength(1);
    expect(validated.data.reviewStudyUndo).toHaveLength(2);
    const restoredConnection = openTestDatabase();
    try {
      const reopened = createLocalApp(
        async () => restoredConnection.database,
        clock,
      );
      value(await reopened.initialize());
      value(await reopened.backup(unusedMedia).restorePackage(validated));
      const resumed = value(
        await reopened.study(scope).resume(scheduled.session.id),
      );
      expect(resumed.current?.id).toBe(restored.current?.id);
      expect(value(await reopened.review(scope).logs(current.card.id))).toEqual(
        [],
      );
    } finally {
      restoredConnection.close();
    }
    value(await study.end(scheduled.session.id));
    const reverse = value(
      await study.start({
        ...config,
        materialId: undefined,
        vocabularyId: current.card.vocabularyId,
        senseId: current.card.senseId,
        direction: 'explanationToTarget',
      }),
    );
    expect(reverse.current?.card).toMatchObject({
      direction: 'explanationToTarget',
      senseId: current.card.senseId,
    });
    expect(reverse.current?.card.id).not.toBe(current.card.id);
    value(
      await study.suspendWord(
        current.card.vocabularyId,
        'explanationToTarget',
        true,
      ),
    );
    expect(value(await study.resume(reverse.session.id))).toMatchObject({
      current: null,
      skipped: 1,
    });
    expect(value(await study.wordSchedule(current.card.vocabularyId))).toEqual([
      expect.objectContaining({
        direction: 'targetToExplanation',
        active: 1,
        suspended: 0,
      }),
      expect.objectContaining({
        direction: 'explanationToTarget',
        active: 0,
        suspended: 1,
      }),
    ]);
    value(await study.end(reverse.session.id));
    const fsrsStudy = createSqliteStudyRepository(
      connection.database,
      scope,
      clock,
      'fsrs',
    );
    const fsrsSession = value(
      await fsrsStudy.start({ ...config, mode: 'scheduled' }),
    );
    const fsrsAttempt = fsrsSession.current!;
    value(
      await fsrsStudy.rate(
        fsrsSession.session.id,
        fsrsAttempt.id,
        fsrsAttempt.card.revision,
        'again',
        false,
      ),
    );
    const [committed] = value(
      await app.review(scope).logs(fsrsAttempt.card.id),
    );
    expect(fsrsAttempt.intervalPreviews?.again).toEqual(
      formatReviewInterval(committed.nextDueAt, clock()),
    );
    expect(fsrsAttempt.intervalPreviews?.again).not.toEqual(
      current.intervalPreviews?.again,
    );
  } finally {
    connection.close();
  }
});

test('FSRS chuẩn bị dữ liệu mới, preview không mutate và từ chối lịch sử legacy thiếu', () => {
  const now = new Date('2026-12-03T01:00:00.000Z');
  const card = {
    id: 'card',
    dueAt: now.toISOString(),
    lastReviewedAt: null,
    repetitions: 0,
  };
  const memory = replayLegacyForFsrs(card, []);
  if (memory === null) throw new Error('Expected new memory state.');
  const snapshot = encodeFsrsState(memory);
  expect(Object.keys(previewFsrs(memory, now))).toHaveLength(4);
  expect(encodeFsrsState(memory)).toBe(snapshot);
  expect(
    decodeFsrsState(encodeFsrsState(scheduleFsrs(memory, 'good', now)))
      ?.last_review,
  ).toEqual(now);
  expect(
    replayLegacyForFsrs(
      { ...card, repetitions: 1, lastReviewedAt: card.dueAt },
      [],
    ),
  ).toBeNull();
});
