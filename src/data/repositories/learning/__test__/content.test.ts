import starter from '../../../../../resources/learning-content/packs/starter-draft.json';
import full from '../../../../../resources/learning-content/packs/full-draft.json';
import { mapBundledLearningContent } from '../map-bundled-content';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { validateCatalog } from '@/domain/learning/validator';

const mapped = mapBundledLearningContent(starter, full);
test('bundles all supplied content, preserving IDs, text, translations, keys and all 352 IPA/POS/examples', () => {
  expect(mapped.catalog.lessons).toHaveLength(30);
  expect(mapped.catalog.decks).toHaveLength(10);
  expect(mapped.placement.questions).toHaveLength(25);
  const originals = [...starter.lessons, ...full.lessons];
  for (const source of originals) {
    const l = mapped.catalog.lessons.find(x => x.id === source.lessonId)!;
    expect(l.sourceText).toBe(source.sourceText);
    expect(l.version).toBe(String(source.version));
    expect(l.translations.map(t => t.translationVi)).toEqual(
      source.segments.map(s => s.translationVi),
    );
    expect(l.quiz.map(q => q.correctOptionId)).toEqual(
      source.quiz.map(q => q.correctOptionId),
    );
    const actual = englishLanguageProcessor.splitSentences(l.sourceText);
    for (const s of l.translations) {
      expect(
        actual.some(
          a => a.start === s.start && a.end === s.end && a.text === s.source,
        ),
      ).toBe(true);
    }
  }
  const words = [
    ...mapped.catalog.lessons.flatMap(l => l.words),
    ...mapped.catalog.decks.flatMap(d => d.entries),
  ];
  expect(words).toHaveLength(352);
  for (const w of words) {
    expect(w.phonetic).toMatch(/^\/.+\/$/);
    expect(w.partOfSpeech).toBeTruthy();
    expect(w.example).toBeTruthy();
    expect(w.exampleTranslation).toBeTruthy();
  }
  expect(mapped.placement.questions.map(q => q.id)).toEqual(
    starter.placement.items.map(q => q.itemId),
  );
});
test.each(['duplicate', 'answer', 'offset', 'attribution'])(
  'rejects invalid content: %s',
  kind => {
    const c = JSON.parse(JSON.stringify(mapped.catalog));
    if (kind === 'duplicate') c.lessons[1].id = c.lessons[0].id;
    if (kind === 'answer') c.lessons[0].quiz[0].correctOptionId = 'missing';
    if (kind === 'offset') c.lessons[0].translations[0].end--;
    if (kind === 'attribution') c.lessons[0].provenance.attribution = '';
    expect(() => validateCatalog(c)).toThrow();
  },
);
test('rejects incompatible pack metadata rather than replacing content or ignoring missing lessons', () => {
  expect(() =>
    mapBundledLearningContent(starter, { ...full, catalogVersion: 'other' }),
  ).toThrow();
  expect(() =>
    mapBundledLearningContent(starter, { ...full, lessons: [] }),
  ).toThrow();
});
