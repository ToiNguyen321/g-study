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
    expect(value(await study.refresh(first.session.id)).current?.id).toBe(
      undone.current?.id,
    );
    value(await study.finish(first.session.id));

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
      value(await study.refresh(scheduled.session.id)).current?.requeued,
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

    // Simulate a backup from the older version that allowed pausing.
    await connection.database.execute(
      "UPDATE review_study_sessions SET status = 'paused' WHERE id = ?",
      [scheduled.session.id],
    );
    const backup = app.backup(unusedMedia);
    const archive = value(await backup.buildArchiveBytes(false));
    const validated = value(backup.inspectArchiveBytes(archive.bytes));
    expect(validated.preview).toMatchObject({
      schemaVersion: 22,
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
      const reopenedStudy = reopened.study(scope);
      expect(await reopenedStudy.refresh(scheduled.session.id)).toMatchObject({
        kind: 'left',
        error: { code: 'notFound' },
      });
      const fresh = value(
        await reopenedStudy.start({
          ...config,
          mode: 'scheduled',
          reveal: 'verified',
          filter: 'due_and_new',
        }),
      );
      expect(fresh.session.id).not.toBe(scheduled.session.id);
      expect(fresh.current?.id).not.toBe(restored.current?.id);
      expect(
        (
          await restoredConnection.database.execute(
            'SELECT status, current_item_id FROM review_study_sessions WHERE id = ?',
            [scheduled.session.id],
          )
        ).rows,
      ).toEqual([{ status: 'ended', current_item_id: null }]);
      expect(value(await reopened.review(scope).logs(current.card.id))).toEqual(
        [],
      );
    } finally {
      restoredConnection.close();
    }
    value(await study.finish(scheduled.session.id));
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
    expect(value(await study.refresh(reverse.session.id))).toMatchObject({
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
    value(await study.finish(reverse.session.id));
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

test('ending a run prunes only unused queue items, including after restart and older backup restore', async () => {
  const connection = openTestDatabase();
  const target = openTestDatabase();
  const clock = () => new Date('2026-12-07T02:00:00Z');
  const app = createLocalApp(async () => connection.database, clock);
  const restoredApp = createLocalApp(async () => target.database, clock);

  try {
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    value(
      await app.importVocabulary(scope, 'vi', [
        { term: 'focus', meaning: 'tập trung' },
        { term: 'habit', meaning: 'thói quen' },
        { term: 'practice', meaning: 'luyện tập' },
      ]),
    );
    const config: StudyConfig = {
      mode: 'scheduled',
      reveal: 'quick',
      direction: 'targetToExplanation',
      filter: 'due_and_new',
      limit: null,
    };
    const study = app.study(scope);
    const run = value(await study.start(config));
    const first = run.current!;
    const next = value(
      await study.rate(
        run.session.id,
        first.id,
        first.card.revision,
        'again',
        false,
      ),
    ).current!;
    const remaining = value(
      await study.rate(
        run.session.id,
        next.id,
        next.card.revision,
        'good',
        false,
      ),
    ).current!;

    const events = (
      await connection.database.execute(
        'SELECT item_id, retry_item_id FROM review_study_events WHERE session_id = ?',
        [run.session.id],
      )
    ).rows;
    const referenced = events
      .flatMap(row => [row.item_id, row.retry_item_id])
      .filter((id): id is string => typeof id === 'string')
      .sort();
    expect(referenced).toHaveLength(3);
    const logs = {
      first: value(await app.review(scope).logs(first.card.id)),
      next: value(await app.review(scope).logs(next.card.id)),
    };

    async function queueIds(
      db = connection.database,
      sessionId = run.session.id,
    ) {
      const { rows } = await db.execute(
        'SELECT id FROM review_study_items WHERE session_id = ? ORDER BY id',
        [sessionId],
      );
      return rows.map(row => row.id);
    }

    const before = await app.analytics(scope).summary(7);
    expect(before).toMatchObject({
      scheduledRatings: 2,
      ratings: { again: 1, good: 1 },
    });

    expect(await queueIds()).toContain(remaining.id);
    value(await study.finish(run.session.id));
    value(await study.finish(run.session.id));
    expect(await queueIds()).toEqual(referenced);
    expect(value(await app.review(scope).logs(first.card.id))).toEqual(
      logs.first,
    );
    expect(value(await app.review(scope).logs(next.card.id))).toEqual(
      logs.next,
    );
    expect(value(await app.review(scope).logs(remaining.card.id))).toEqual([]);

    expect(await app.analytics(scope).summary(7)).toMatchObject({
      scheduledRatings: before.scheduledRatings,
      ratings: before.ratings,
    });

    // Older archives can still contain an unused item and an ended run's cursor.
    await connection.database.execute(
      'INSERT INTO review_study_items (id, owner_id, session_id, card_id, sort_order, initial) VALUES (?, ?, ?, ?, 99, 1)',
      [remaining.id, scope.ownerId, run.session.id, remaining.card.id],
    );
    const {
      rows: [cursor],
    } = await connection.database.execute(
      'INSERT INTO review_study_items (owner_id, session_id, card_id, sort_order, initial) VALUES (?, ?, ?, 100, 1) RETURNING id',
      [scope.ownerId, run.session.id, remaining.card.id],
    );
    expect(typeof cursor.id).toBe('string');
    await connection.database.execute(
      'UPDATE review_study_sessions SET current_item_id = ? WHERE id = ?',
      [String(cursor.id), run.session.id],
    );
    const archivedQueue = [...referenced, String(cursor.id)].sort();
    const active = value(await study.start(config));
    const activeIds = await queueIds(connection.database, active.session.id);
    expect(activeIds.length).toBeGreaterThan(0);

    const backup = app.backup(unusedMedia);
    const archive = value(await backup.buildArchiveBytes(false));
    const pkg = value(backup.inspectArchiveBytes(archive.bytes));
    expect(
      pkg.data.reviewStudyItems.some(item => item.id === remaining.id),
    ).toBe(true);
    value(await restoredApp.initialize());
    value(await restoredApp.backup(unusedMedia).restorePackage(pkg));
    expect(await queueIds(target.database)).toEqual(archivedQueue);
    expect(await queueIds(target.database, active.session.id)).toEqual(
      activeIds,
    );
    expect(value(await restoredApp.review(scope).logs(first.card.id))).toEqual(
      logs.first,
    );
    expect(await restoredApp.analytics(scope).summary(7)).toMatchObject({
      scheduledRatings: before.scheduledRatings,
      ratings: before.ratings,
    });
    expect(
      (await target.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);

    const reopened = createLocalApp(async () => connection.database, clock);
    value(await reopened.initialize());
    expect(await queueIds()).toEqual(archivedQueue);
    expect(await queueIds(connection.database, active.session.id)).toEqual(
      activeIds,
    );
    expect(
      (await connection.database.execute('PRAGMA foreign_key_check')).rows,
    ).toEqual([]);
  } finally {
    target.close();
    connection.close();
  }
});
