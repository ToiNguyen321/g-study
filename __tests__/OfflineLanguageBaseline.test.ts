/// <reference types="node" />
import { DatabaseSync } from 'node:sqlite';

import { createDictionaryLookup } from '@/data/repositories/dictionary/dictionary-lookup';
import { bundledLearningCatalog } from '@/data/repositories/learning/catalog';
import { createLocalApp } from '@/di/local-app';
import { explainContextBaseline } from '@/domain/use-cases/offline-language/baseline';
import { createOfflineTranslation } from '@/domain/use-cases/translation/offline-translation';
import type { ResultState } from '@/core/result-state';

import { openTestDatabase } from '../test-utils/open-test-database';
import { fakeOfflineTranslation } from '../test-utils/fake-offline-translation';

function unwrap<T>(value: ResultState<T, unknown>): T {
  if (value.kind === 'left') throw value.error;
  return value.value;
}

test('real catalog snapshot → baseline preview → explicit F03 save preserves source and does not grade', async () => {
  const connection = openTestDatabase();
  const pack = new DatabaseSync(
    'resources/dictionary/dictionary-basic-v1.sqlite',
    { readOnly: true },
  );
  try {
    const dictionary = createDictionaryLookup(
      {
        execute: async (sql, values = []) => ({
          rows: pack.prepare(sql).all(...values),
        }),
      },
      'T18 Basic QA',
    );
    const app = createLocalApp(
      async () => connection.database,
      () => new Date('2026-12-07T10:00:00Z'),
    );
    const workspace = unwrap(await app.initialize());
    const scope = {
      ownerId: workspace.profile.id,
      languageProfileId: workspace.languageProfile.id,
    };
    const catalog = await bundledLearningCatalog();
    const lessons = app.lessons(scope);
    const materialId = await lessons.open(catalog.lessons[0]);
    const lesson = await lessons.forReader(materialId);
    expect(lesson).not.toBeNull();
    const word = lesson!.words[0];
    const segment = lesson!.translations.find(
      item => item.id === word.sourceSegmentId,
    )!;
    const start = segment.source.indexOf(word.term);
    const input = {
      term: word.term,
      context: segment.source,
      start,
      end: start + word.term.length,
    };
    const result = await explainContextBaseline(
      input,
      dictionary,
      lesson,
      new AbortController().signal,
    );
    expect(result.kind).toBe('catalog');
    if (result.kind !== 'catalog') throw Error('Missing editorial result');
    const vocabulary = app.vocabulary(scope, 'vi');
    const id = unwrap(
      await vocabulary.save({
        word: { surfaceForm: word.term, type: 'word', personalNote: '' },
        sense: {
          kind: 'new',
          draft: {
            meaning: result.sense.meaning,
            definition: '',
            example: result.sense.example ?? '',
            exampleTranslation: result.exampleTranslation ?? '',
            sourceAttribution: result.sense.source,
          },
        },
      }),
    );
    expect(unwrap(await vocabulary.get(id)).senses[0]).toMatchObject({
      meaning: word.meaning,
      example: word.example,
      sourceAttribution: word.sourceAttribution,
    });
    const fallback = await explainContextBaseline(
      input,
      dictionary,
      null,
      new AbortController().signal,
    );
    expect(['candidates', 'insufficient']).toContain(fallback.kind);
    const fake = fakeOfflineTranslation();
    const translation = createOfflineTranslation(
      scope,
      fake.runtime,
      () => () => true,
    );
    expect(
      (
        await translation.translate(
          { text: segment.source, sourceLanguage: 'en', targetLanguage: 'vi' },
          new AbortController().signal,
        )
      ).kind,
    ).toBe('right');
    const rows = await connection.database.execute(
      'SELECT count(*) AS n FROM assessments',
    );
    expect(rows.rows[0].n).toBe(0);
  } finally {
    pack.close();
    connection.close();
  }
});
