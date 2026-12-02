import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import { openTestDatabase } from '../test-utils/open-test-database';

function value<T, E>(result: ResultState<T, E>) {
  if (result.kind === 'left') throw result.error;
  return result.value;
}

function fixedOffsetDayKey(offsetMinutes: number) {
  return (isoTimestamp: string) => {
    const shifted = new Date(Date.parse(isoTimestamp) + offsetMinutes * 60_000);
    const year = shifted.getUTCFullYear();
    const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
    const day = String(shifted.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
}

test('F08-A5: trạng thái rỗng trả 0, khớp fixture thật và tách đúng ranh giới ngày local', async () => {
  let clock = new Date('2026-12-02T16:30:00.000Z');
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

    const utcDashboard = app.dashboard(scope, fixedOffsetDayKey(0));
    const vnDashboard = app.dashboard(scope, fixedOffsetDayKey(420));

    // Zero state.
    expect(value(await utcDashboard.today())).toEqual({
      targetLanguage: 'en',
      dueCardsCount: 0,
      activeVocabularyCount: 0,
      continueReading: null,
      recentAttempts: [],
    });
    expect(value(await utcDashboard.progress())).toEqual({
      targetLanguage: 'en',
      activeVocabularyCount: 0,
      reviewLogsCount: 0,
      submittedAttemptsCount: 0,
      activeLocalDaysCount: 0,
      recentAttempts: [],
    });

    // Populate material, reader progress, vocabulary, review log, and dictation attempt.
    const library = app.library(scope);
    const material = value(
      await library.save(
        {
          title: 'Daily reading',
          tags: [],
          sourceText: 'First sentence. Second sentence.',
        },
        null,
      ),
    );
    const reader = app.reader(scope);
    const doc = value(await reader.read(material.id));
    value(
      await reader.setProgress({
        materialId: material.id,
        contentVersion: 1,
        segmentId: doc.segments[1].id,
      }),
    );

    const vocabulary = app.vocabulary(scope, 'vi');
    const archivedWordId = value(
      await vocabulary.save({
        word: { surfaceForm: 'hidden', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'ẩn',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
      }),
    );
    value(
      await vocabulary.setArchived(
        value(await vocabulary.get(archivedWordId)),
        true,
      ),
    );
    value(
      await vocabulary.save({
        word: { surfaceForm: 'visible', type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: 'hiện',
            definition: '',
            example: '',
            exampleTranslation: '',
          },
        },
      }),
    );

    // At 16:30Z on Dec 2 -> 23:30 +07:00 on Dec 2.
    const review = app.review(scope);
    const card = value(await review.dueQueue()).cards[0];
    value(
      await review.rate({
        cardId: card.id,
        revision: card.revision,
        rating: 'good',
        actionId: 'day-boundary-1',
      }),
    );

    // Move clock to 17:30Z on Dec 2 -> still Dec 2 in UTC, but 00:30 Dec 3 in +07:00!
    clock = new Date('2026-12-02T17:30:00.000Z');
    const dictation = app.dictation(scope, 'en');
    const draft = value(
      await dictation.open({
        materialId: material.id,
        contentVersion: 1,
        segmentId: doc.segments[0].id,
      }),
    );
    value(await dictation.submit(draft, 'First sentence.', false));

    const today = value(await utcDashboard.today());
    expect(today.dueCardsCount).toBe(0);
    expect(today.activeVocabularyCount).toBe(1);
    expect(today.continueReading).toMatchObject({
      materialId: material.id,
      sentenceNumber: 2,
      totalSentences: 2,
    });
    expect(today.recentAttempts).toHaveLength(1);

    const utcProgress = value(await utcDashboard.progress());
    expect(utcProgress).toMatchObject({
      activeVocabularyCount: 1,
      reviewLogsCount: 1,
      submittedAttemptsCount: 1,
      activeLocalDaysCount: 1,
    });

    const vnProgress = value(await vnDashboard.progress());
    expect(vnProgress).toMatchObject({
      activeVocabularyCount: 1,
      reviewLogsCount: 1,
      submittedAttemptsCount: 1,
      activeLocalDaysCount: 2,
    });
  } finally {
    connection.close();
  }
});
