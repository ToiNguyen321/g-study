import type { LessonDefinition } from '@/domain/learning/content';
import { editorialTranslationReference } from '../translation-reference';

const source = 'She did not buy three books.';
const target = 'Cô ấy không mua ba cuốn sách.';
const lesson: LessonDefinition = {
  id: 'books',
  version: '1',
  level: 'A1',
  topic: 'study',
  order: 1,
  title: 'Books',
  descriptionVi: '',
  sourceText: source,
  provenance: {
    author: 'GStudy',
    sourceUrl: '',
    accessedAt: '',
    license: null,
    attribution: 'GStudy T21',
    review: 'ai-reviewed',
    reviewer: null,
    reviewedAt: null,
  },
  translations: [
    { id: 'one', start: 0, end: source.length, source, translationVi: target },
  ],
  words: [],
  quiz: [],
};

it('provides the exact counterpart in each direction without an answer or assessment', () => {
  expect(
    editorialTranslationReference(
      { text: source, sourceLanguage: 'en-US', targetLanguage: 'vi' },
      lesson,
    ),
  ).toEqual({
    text: target,
    source: 'GStudy T21',
    lessonId: 'books',
    lessonVersion: '1',
  });
  expect(
    editorialTranslationReference(
      { text: target, sourceLanguage: 'vi', targetLanguage: 'en-US' },
      lesson,
    )?.text,
  ).toBe(source);
});
it('abstains for changed facts, unsupported pairs, drafts and ambiguous reference sentences', () => {
  expect(
    editorialTranslationReference(
      {
        text: source.replace('not ', ''),
        sourceLanguage: 'en',
        targetLanguage: 'vi',
      },
      lesson,
    ),
  ).toBeNull();
  expect(
    editorialTranslationReference(
      { text: source, sourceLanguage: 'en', targetLanguage: 'fr' },
      lesson,
    ),
  ).toBeNull();
  expect(
    editorialTranslationReference(
      { text: source, sourceLanguage: 'en', targetLanguage: 'vi' },
      { ...lesson, provenance: { ...lesson.provenance, review: 'draft' } },
    ),
  ).toBeNull();
  expect(
    editorialTranslationReference(
      { text: source, sourceLanguage: 'en', targetLanguage: 'vi' },
      {
        ...lesson,
        translations: [...lesson.translations, ...lesson.translations],
      },
    ),
  ).toBeNull();
  expect(
    editorialTranslationReference(
      { text: source, sourceLanguage: 'en', targetLanguage: 'vi' },
      { ...lesson, sourceText: 'Changed material.' },
    ),
  ).toBeNull();
});
