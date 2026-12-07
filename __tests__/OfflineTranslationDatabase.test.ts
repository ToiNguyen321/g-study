import type { ResultState } from '@/core/result-state';
import { createLocalApp } from '@/di/local-app';
import { createOfflineTranslation } from '@/domain/use-cases/translation/offline-translation';
import { runOfflineArticleTranslation } from '@/domain/use-cases/translation/offline-article';

import { fakeOfflineTranslation } from '../test-utils/fake-offline-translation';
import { openTestDatabase } from '../test-utils/open-test-database';

function unwrap<T, E>(value: ResultState<T, E>) {
  if (value.kind === 'left') throw value.error;
  return value.value;
}

test('article cancel/retry preserves manual snapshots and commits only missing sentences', async () => {
  const connection = openTestDatabase();
  try {
    const app = createLocalApp(
      async () => connection.database,
      () => new Date('2026-12-07T02:00:00Z'),
    );
    const workspace = unwrap(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const pair = { sourceLanguage: 'en', targetLanguage: 'vi' };
    const translations = app.translation(scope, pair, async () => null);
    const material = unwrap(
      await app.library(scope).save(
        {
          title: 'QA offline translation',
          tags: [],
          sourceText: Array.from(
            { length: 30 },
            (_, index) => `This is sentence number ${index + 1}.`,
          ).join(' '),
        },
        null,
      ),
    );
    const document = unwrap(await app.reader(scope).read(material.id));
    expect(document.segments).toHaveLength(30);
    const location = {
      materialId: material.id,
      contentVersion: document.contentVersion,
    };
    for (const segment of document.segments.slice(0, 3)) {
      unwrap(
        await translations.save({
          ...location,
          segmentId: segment.id,
          original: null,
          origin: 'manual',
          text: `Manual ${segment.id}`,
        }),
      );
    }
    const existing = unwrap(await translations.list(location));
    const fake = fakeOfflineTranslation();
    const service = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => true,
    );
    // Editorial snapshots are owned by T21, not synthetic manual/AI rows in F04.
    const catalog = await runOfflineArticleTranslation({
      document,
      existing: new Map(),
      pair,
      service,
      catalogSegmentIds: new Set(document.segments.map(segment => segment.id)),
      signal: new AbortController().signal,
      canPublish: () => true,
      save: translations.save,
      onSaved: () => {},
      onProgress: () => {},
    });
    expect(catalog).toEqual({ completed: 0, total: 0 });
    expect(fake.runtime.translate).not.toHaveBeenCalled();
    const controller = new AbortController();
    const progress: number[] = [];
    const first = await runOfflineArticleTranslation({
      document,
      existing: new Map(existing.map(item => [item.segmentId, item])),
      pair,
      service,
      signal: controller.signal,
      canPublish: () => true,
      save: translations.save,
      onSaved: () => {},
      onProgress: done => {
        progress.push(done);
        if (done === 5) controller.abort();
      },
    });
    expect(first).toMatchObject({
      completed: 5,
      total: 27,
      error: { code: 'cancelled' },
    });
    expect(progress).toEqual([0, 1, 2, 3, 4, 5]);
    const partial = unwrap(await translations.list(location));
    expect(partial).toHaveLength(8);
    const retry = await runOfflineArticleTranslation({
      document,
      existing: new Map(partial.map(item => [item.segmentId, item])),
      pair,
      service,
      signal: new AbortController().signal,
      canPublish: () => true,
      save: translations.save,
      onSaved: () => {},
      onProgress: () => {},
    });
    expect(retry).toEqual({ completed: 22, total: 22 });
    const saved = unwrap(await translations.list(location));
    expect(saved).toHaveLength(30);
    for (const manual of existing)
      expect(saved.find(item => item.id === manual.id)).toEqual(manual);

    const reverse = unwrap(
      await translations.open(
        { ...location, segmentId: document.segments[0].id },
        'reverse',
      ),
    );
    expect(reverse.referenceText).toBe(
      existing.find(item => item.segmentId === document.segments[0].id)?.text,
    );
    const submitted = unwrap(
      await translations.writeAttempt(reverse, 'Another valid wording.', true),
    );
    const result = unwrap(await translations.readResult(submitted.id));
    expect(result.attempt.userAnswer).toBe('Another valid wording.');
    expect(result.assessments).toEqual([]);
  } finally {
    connection.close();
  }
});
