import type { LessonDefinition } from '@/domain/learning/content';
import type { OfflineDictionary } from '@/domain/services/offline-dictionary';
import { explainContextBaseline, rankDictionaryCandidates } from '../baseline';

const context = 'She sat on the river bank.';
const input = { term: 'bank', context, start: 21, end: 25 };
const river = {
  id: 'river',
  meaning: 'bờ sông',
  example: context,
  source: 'T18',
};
const money = {
  id: 'money',
  meaning: 'ngân hàng',
  example: 'I put money in the bank.',
  source: 'T18',
};
const lookup = jest.fn<
  ReturnType<OfflineDictionary['lookup']>,
  Parameters<OfflineDictionary['lookup']>
>();
const dictionary: OfflineDictionary = { lookup, batchLookup: async () => [] };
const lesson: LessonDefinition = {
  id: 'river-lesson',
  version: '2',
  level: 'A1',
  topic: 'nature',
  order: 1,
  title: 'River',
  descriptionVi: 'Bờ sông',
  sourceText: context,
  provenance: {
    author: 'GStudy',
    sourceUrl: '',
    accessedAt: '',
    license: null,
    attribution: 'GStudy T21',
    review: 'ai-reviewed',
    reviewer: 'AI',
    reviewedAt: null,
  },
  translations: [
    {
      id: 'sentence-1',
      start: 0,
      end: context.length,
      source: context,
      translationVi: 'Cô ấy ngồi trên bờ sông.',
    },
  ],
  words: [
    {
      term: 'bank',
      meaning: 'bờ sông',
      sourceSegmentId: 'sentence-1',
      example: context,
      exampleTranslation: 'Cô ấy ngồi trên bờ sông.',
    },
  ],
  quiz: [],
};
beforeEach(() => {
  lookup.mockReset();
  lookup.mockResolvedValue({ kind: 'match', senses: [money, river] });
});

it('uses exact owned T21 context without dictionary inference and preserves provenance', async () => {
  const value = await explainContextBaseline(
    input,
    dictionary,
    lesson,
    new AbortController().signal,
  );
  expect(value).toMatchObject({
    kind: 'catalog',
    lessonId: 'river-lesson',
    lessonVersion: '2',
    sense: { meaning: 'bờ sông', source: 'GStudy T21' },
  });
  expect(lookup).not.toHaveBeenCalled();
});
it('orders real T18 senses but never claims a selected meaning or score', async () => {
  const value = await explainContextBaseline(
    input,
    dictionary,
    null,
    new AbortController().signal,
  );
  expect(value).toEqual({ kind: 'candidates', senses: [river, money] });
  expect(value).not.toHaveProperty('score');
  expect(rankDictionaryCandidates('unknown context', [money, river])).toEqual([
    money,
    river,
  ]);
});
it('rejects stale sentence identity, repeated occurrences and unreviewed editorial metadata', async () => {
  for (const candidate of [
    { ...lesson, sourceText: 'changed' },
    { ...lesson, words: [{ ...lesson.words[0], sourceSegmentId: 'wrong' }] },
    {
      ...lesson,
      provenance: { ...lesson.provenance, review: 'draft' as const },
    },
  ])
    expect(
      await explainContextBaseline(
        input,
        dictionary,
        candidate,
        new AbortController().signal,
      ),
    ).toMatchObject({ kind: 'candidates' });
  const twice = 'The bank is near another bank.';
  expect(
    await explainContextBaseline(
      { term: 'bank', context: twice, start: 4, end: 8 },
      dictionary,
      {
        ...lesson,
        sourceText: twice,
        translations: [
          { ...lesson.translations[0], source: twice, end: twice.length },
        ],
      },
      new AbortController().signal,
    ),
  ).toMatchObject({ kind: 'candidates' });
});
it('rejects wrong offsets, bounds and cancellation, and does not salvage late results', async () => {
  expect(
    await explainContextBaseline(
      { ...input, start: 0 },
      dictionary,
      lesson,
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'invalidInput' });
  const controller = new AbortController();
  lookup.mockImplementation(async () => {
    controller.abort();
    return { kind: 'match', senses: [river] };
  });
  expect(
    await explainContextBaseline(input, dictionary, null, controller.signal),
  ).toEqual({ kind: 'cancelled' });
});
it('returns insufficient on OOV instead of inventing a meaning', async () => {
  lookup.mockResolvedValue({ kind: 'missing' });
  expect(
    await explainContextBaseline(
      input,
      dictionary,
      null,
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'insufficient' });
});
