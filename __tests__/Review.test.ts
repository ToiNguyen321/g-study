/// <reference types="node" />
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import {
  cardActiveRecallHint,
  ebbinghausCurvePoints,
  ebbinghausRetention,
  ebbinghausStabilityDays,
  previewInterval,
  scheduleReview,
} from '@/domain/use-cases/review/schedule';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

test('scheduleReview tính đúng bốn mức đánh giá, trần 365 ngày và lapses/repetitions', () => {
  const baseTime = new Date('2026-12-02T10:00:00.000Z');
  const fresh = {
    dueAt: '2026-12-02T10:00:00.000Z',
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
  };

  expect(scheduleReview(fresh, 'again', baseTime)).toEqual({
    intervalDays: 0,
    repetitions: 1,
    lapses: 1,
    reviewedAt: '2026-12-02T10:00:00.000Z',
    previousDueAt: '2026-12-02T10:00:00.000Z',
    nextDueAt: '2026-12-02T10:10:00.000Z',
  });
  expect(scheduleReview(fresh, 'hard', baseTime)).toMatchObject({
    intervalDays: 1,
    repetitions: 1,
    lapses: 0,
    nextDueAt: '2026-12-03T10:00:00.000Z',
  });
  expect(scheduleReview(fresh, 'good', baseTime)).toMatchObject({
    intervalDays: 1,
    repetitions: 1,
    lapses: 0,
    nextDueAt: '2026-12-03T10:00:00.000Z',
  });
  expect(scheduleReview(fresh, 'easy', baseTime)).toMatchObject({
    intervalDays: 3,
    repetitions: 1,
    lapses: 0,
    nextDueAt: '2026-12-05T10:00:00.000Z',
  });

  const mature = {
    dueAt: '2026-12-02T10:00:00.000Z',
    intervalDays: 10,
    repetitions: 4,
    lapses: 1,
  };
  expect(scheduleReview(mature, 'hard', baseTime).intervalDays).toBe(12);
  expect(scheduleReview(mature, 'good', baseTime).intervalDays).toBe(20);
  expect(scheduleReview(mature, 'easy', baseTime).intervalDays).toBe(30);

  const capped = { ...mature, intervalDays: 300 };
  expect(scheduleReview(capped, 'hard', baseTime).intervalDays).toBe(360);
  expect(scheduleReview(capped, 'good', baseTime).intervalDays).toBe(365);
  expect(scheduleReview(capped, 'easy', baseTime).intervalDays).toBe(365);
});

test('F07-A1/A2/A3: thẻ mới đến hạn ngay, archive rời hàng, restore giữ lịch, bấm lặp chỉ một log và giữ qua restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gstudy-review-'));
  const path = join(dir, 'app.sqlite');
  let clock = new Date('2026-12-02T10:00:00.000Z');
  let connection = openTestDatabase(path);
  try {
    const app = createLocalApp(
      async () => connection.database,
      () => clock,
    );
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const vocabulary = app.vocabulary(scope, 'vi');
    const review = app.review(scope);

    const firstId = value(
      await vocabulary.save({
        word: { surfaceForm: 'resilient', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'kiên cường',
            definition: '',
            example: 'She stayed resilient.',
            exampleTranslation: 'Cô ấy vẫn kiên cường.',
          },
        },
      }),
    );
    clock = new Date('2026-12-02T10:00:01.000Z');
    value(
      await vocabulary.save({
        word: { surfaceForm: 'steady', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'ổn định',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
      }),
    );
    clock = new Date('2026-12-02T10:00:02.000Z');
    const first = value(await vocabulary.get(firstId));

    const initialQueue = value(await review.dueQueue());
    expect(initialQueue.cards.map(card => card.surfaceForm)).toEqual([
      'resilient',
      'steady',
    ]);

    // Archive removes from active due queue; restore keeps schedule.
    value(await vocabulary.setArchived(first, true));
    expect(
      value(await review.dueQueue()).cards.map(card => card.surfaceForm),
    ).toEqual(['steady']);
    const archivedWord = value(await vocabulary.get(firstId));
    value(await vocabulary.setArchived(archivedWord, false));
    expect(
      value(await review.dueQueue()).cards.map(card => card.surfaceForm),
    ).toEqual(['resilient', 'steady']);

    // Double-tap with same actionId writes only one log and updates card once.
    const targetCard = value(await review.dueQueue()).cards[0];
    const [outcomeA, outcomeB] = await Promise.all([
      review.rate({
        cardId: targetCard.id,
        revision: targetCard.revision,
        rating: 'again',
        actionId: 'tap-1',
      }),
      review.rate({
        cardId: targetCard.id,
        revision: targetCard.revision,
        rating: 'again',
        actionId: 'tap-1',
      }),
    ]);
    expect(value(outcomeA).log.id).toBe(value(outcomeB).log.id);
    expect(value(outcomeA).card.revision).toBe(targetCard.revision + 1);
    expect(value(await review.logs(targetCard.id))).toHaveLength(1);
    // Manual vocabulary status remains untouched by SRS rating.
    expect(value(await vocabulary.get(firstId)).status).toBe('new');

    // Rate second card 'good' (+1 day) and verify queue boundaries at +9m, +10m, +1d.
    const secondCard = value(await review.dueQueue()).cards[0];
    expect(secondCard.surfaceForm).toBe('steady');
    value(
      await review.rate({
        cardId: secondCard.id,
        revision: secondCard.revision,
        rating: 'good',
        actionId: 'tap-2',
      }),
    );

    clock = new Date('2026-12-02T10:10:01.000Z');
    expect(value(await review.dueQueue()).cards).toHaveLength(0);

    clock = new Date('2026-12-02T10:10:02.000Z');
    expect(
      value(await review.dueQueue()).cards.map(card => card.surfaceForm),
    ).toEqual(['resilient']);

    // Close and reopen DB to confirm persistence.
    connection.close();
    connection = openTestDatabase(path);
    const reopened = createLocalApp(
      async () => connection.database,
      () => clock,
    );
    value(await reopened.initialize());
    const reopenedReview = reopened.review(scope);
    expect(
      value(await reopenedReview.dueQueue()).cards.map(
        card => card.surfaceForm,
      ),
    ).toEqual(['resilient']);
    expect(value(await reopenedReview.logs(targetCard.id))).toHaveLength(1);

    clock = new Date('2026-12-03T10:00:02.000Z');
    expect(
      value(await reopenedReview.dueQueue()).cards.map(
        card => card.surfaceForm,
      ),
    ).toEqual(['resilient', 'steady']);
  } finally {
    connection.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('giới hạn mục tiêu ngày, từ chối sai revision và rollback khi ghi log lỗi', async () => {
  const clock = new Date('2026-12-02T10:00:00.000Z');
  const connection = openTestDatabase();
  try {
    const app = createLocalApp(
      async () => connection.database,
      () => clock,
    );
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const vocabulary = app.vocabulary(scope, 'vi');
    const review = app.review(scope);

    for (let i = 1; i <= 3; i++) {
      value(
        await vocabulary.save({
          word: { surfaceForm: `term-${i}`, type: 'word', personalNote: '' },
          sense: {
            kind: 'new',
            draft: {
              meaning: `nghĩa ${i}`,
              definition: '',
              example: '',
              exampleTranslation: '',
            },
          },
        }),
      );
    }

    const limited = value(await review.dueQueue(2));
    expect(limited.cards).toHaveLength(2);
    expect(limited.dueTotal).toBe(3);

    const card = limited.cards[0];
    await connection.database.execute(
      `CREATE TRIGGER fail_log BEFORE INSERT ON review_logs BEGIN SELECT RAISE(ABORT, 'fixture'); END`,
    );
    expect(
      await review.rate({
        cardId: card.id,
        revision: card.revision,
        rating: 'easy',
        actionId: 'fail-1',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'storage' } });
    // Card revision and dueAt must remain rolled back.
    expect(value(await review.dueQueue(2)).cards[0].revision).toBe(
      card.revision,
    );
    await connection.database.execute('DROP TRIGGER fail_log');

    value(
      await review.rate({
        cardId: card.id,
        revision: card.revision,
        rating: 'easy',
        actionId: 'ok-1',
      }),
    );
    expect(
      await review.rate({
        cardId: card.id,
        revision: card.revision,
        rating: 'good',
        actionId: 'stale-rev',
      }),
    ).toMatchObject({ kind: 'left', error: { code: 'conflict' } });
  } finally {
    connection.close();
  }
});

test('previewInterval và dueQueue lọc theo bài đọc cùng thống kê Ebbinghaus thực', async () => {
  const clock = new Date('2026-12-02T10:00:00.000Z');
  const fresh = {
    dueAt: '2026-12-02T10:00:00.000Z',
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
  };
  expect(previewInterval(fresh, 'again', clock)).toEqual({
    unit: 'minutes',
    count: 10,
  });
  expect(previewInterval(fresh, 'hard', clock)).toEqual({
    unit: 'days',
    count: 1,
  });
  expect(previewInterval(fresh, 'good', clock)).toEqual({
    unit: 'days',
    count: 1,
  });
  expect(previewInterval(fresh, 'easy', clock)).toEqual({
    unit: 'days',
    count: 3,
  });

  const connection = openTestDatabase();
  try {
    const app = createLocalApp(
      async () => connection.database,
      () => clock,
    );
    const workspace = value(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const library = app.library(scope);
    const reader = app.reader(scope);
    const vocabulary = app.vocabulary(scope, 'vi');
    const review = app.review(scope);

    const materialOne = value(
      await library.save(
        {
          title: 'Bai doc mot',
          sourceText: 'Focus builds mastery daily.',
          tags: ['Productivity', 'IELTS'],
        },
        null,
      ),
    );
    const docOne = value(await reader.read(materialOne.id));
    const segOne = docOne.segments[0];

    const materialTwo = value(
      await library.save(
        {
          title: 'Bai doc hai',
          sourceText: 'Steady habits grow fluency.',
          tags: ['IELTS'],
        },
        null,
      ),
    );
    const docTwo = value(await reader.read(materialTwo.id));
    const segTwo = docTwo.segments[0];

    const wordOneId = value(
      await vocabulary.save({
        word: { surfaceForm: 'Focus', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'tập trung',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
        source: {
          materialId: materialOne.id,
          contentVersion: docOne.contentVersion,
          segmentId: segOne.id,
          start: 0,
          end: 5,
          text: 'Focus',
        },
      }),
    );

    const wordTwoId = value(
      await vocabulary.save({
        word: { surfaceForm: 'Steady', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'vững vàng',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
        source: {
          materialId: materialTwo.id,
          contentVersion: docTwo.contentVersion,
          segmentId: segTwo.id,
          start: 0,
          end: 6,
          text: 'Steady',
        },
      }),
    );

    const wordTwo = value(await vocabulary.get(wordTwoId));
    value(await vocabulary.setStatus(wordTwo, 'mastered'));
    expect(wordOneId).toBeTruthy();

    const allQueue = value(await review.dueQueue());
    expect(allQueue.cards.map(c => c.surfaceForm).sort()).toEqual([
      'Focus',
      'Steady',
    ]);
    expect(allQueue.stats).toMatchObject({
      newCount: 1,
      learningCount: 1,
      reviewingCount: 0,
      dueCount: 2,
      masteredCount: 1,
      totalCount: 2,
      totalReviews: 0,
      retentionRate: null,
      avgRetentionPercent: 100,
    });

    const filteredOne = value(
      await review.dueQueue({ materialId: materialOne.id }),
    );
    expect(filteredOne.cards.map(c => c.surfaceForm)).toEqual(['Focus']);
    expect(filteredOne.stats).toMatchObject({
      newCount: 1,
      learningCount: 1,
      dueCount: 1,
      masteredCount: 0,
      totalCount: 1,
    });

    const filteredTwo = value(
      await review.dueQueue({ materialId: materialTwo.id }),
    );
    expect(filteredTwo.cards.map(c => c.surfaceForm)).toEqual(['Steady']);
    expect(filteredTwo.stats).toMatchObject({
      learningCount: 0,
      dueCount: 1,
      masteredCount: 1,
      totalCount: 1,
    });

    // Topic filtering by tags across reading materials.
    const byTopicProd = value(await review.dueQueue({ tag: 'productivity' }));
    expect(byTopicProd.cards.map(c => c.surfaceForm)).toEqual(['Focus']);
    const byTopicIelts = value(await review.dueQueue({ tag: 'IELTS' }));
    expect(byTopicIelts.cards.map(c => c.surfaceForm).sort()).toEqual([
      'Focus',
      'Steady',
    ]);

    const deckSummary = value(await review.decks());
    expect(deckSummary.all).toEqual({ totalCount: 2, dueCount: 2 });
    expect(deckSummary.materials).toHaveLength(2);
    expect(
      deckSummary.topics.map(t => ({
        id: t.id,
        total: t.totalCount,
        due: t.dueCount,
      })),
    ).toEqual(
      expect.arrayContaining([
        { id: 'IELTS', total: 2, due: 2 },
        { id: 'Productivity', total: 1, due: 1 },
      ]),
    );

    // Rate one card and confirm real retention/review stats update.
    const focusCard = filteredOne.cards[0];
    value(
      await review.rate({
        cardId: focusCard.id,
        revision: focusCard.revision,
        rating: 'good',
        actionId: 'stats-good-1',
      }),
    );
    const afterRate = value(
      await review.dueQueue({ materialId: materialOne.id }),
    );
    expect(afterRate.stats).toMatchObject({
      totalReviews: 1,
      goodCount: 1,
      retentionRate: 100,
    });
    expect(afterRate.stats.avgStabilityDays).toBeGreaterThan(0);

    // Verify Ebbinghaus curve helpers & Active Recall hint generation.
    const stability = ebbinghausStabilityDays({
      intervalDays: 10,
      repetitions: 3,
      lapses: 0,
    });
    expect(stability).toBeGreaterThan(90);
    const retentionAtDue = ebbinghausRetention(
      {
        intervalDays: 10,
        repetitions: 3,
        lapses: 0,
        lastReviewedAt: '2026-12-02T10:00:00.000Z',
      },
      new Date('2026-12-12T10:00:00.000Z'),
    );
    expect(retentionAtDue).toBeCloseTo(0.9, 1);
    expect(ebbinghausCurvePoints(stability)).toHaveLength(7);
    expect(
      cardActiveRecallHint({
        surfaceForm: 'focus',
        meaning: 'tập trung',
        example: 'Stay sharp and focus on the task.',
      }),
    ).toBe('Stay sharp and _____ on the task.');
    expect(
      cardActiveRecallHint({
        surfaceForm: 'focus',
        meaning: 'tập trung',
        example: '',
      }),
    ).toBe('t•• t••••');
  } finally {
    connection.close();
  }
});
