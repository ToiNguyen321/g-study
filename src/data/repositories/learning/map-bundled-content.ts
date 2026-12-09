import type {
  ContentCatalog,
  PlacementDefinition,
  Provenance,
} from '@/domain/learning/content';
import {
  validateCatalog,
  validatePlacement,
} from '@/domain/learning/validator';

function object(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v))
    throw new Error('invalidContentObject');
  return v as Record<string, unknown>;
}
function list(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) throw new Error('invalidContentList');
  return v.map(object);
}
function string(v: unknown): string {
  if (typeof v !== 'string') throw new Error('invalidContentString');
  return v;
}
function version(v: unknown): string {
  if (!Number.isSafeInteger(v) || Number(v) < 1)
    throw new Error('invalidContentVersion');
  return String(v);
}
function topics(v: unknown): string[] {
  if (!Array.isArray(v) || !v.length) return [];
  return v.map(string);
}
function word(v: Record<string, unknown>, attribution: string) {
  return {
    term: string(v.surfaceForm),
    type: string(v.type),
    meaning: string(v.meaning),
    sourceAttribution: attribution,
    ...(typeof v.phonetic === 'string' ? { phonetic: v.phonetic } : {}),
    ...(typeof v.partOfSpeech === 'string'
      ? { partOfSpeech: v.partOfSpeech }
      : {}),
    ...(typeof v.phoneticLocale === 'string'
      ? { phoneticLocale: v.phoneticLocale }
      : {}),
    ...(typeof v.sourceSegmentId === 'string'
      ? { sourceSegmentId: v.sourceSegmentId }
      : {}),
    ...(typeof v.example === 'string' ? { example: v.example } : {}),
    ...(typeof v.exampleTranslation === 'string'
      ? { exampleTranslation: v.exampleTranslation }
      : {}),
  };
}
function question(v: Record<string, unknown>, band: unknown) {
  return {
    id: string(v.itemId),
    band,
    skill: v.kind ?? 'reading',
    prompt: string(v.prompt),
    options: list(v.options).map(o => ({
      id: string(o.optionId),
      text: string(o.text),
    })),
    correctOptionId: string(v.correctOptionId),
    rationaleVi: string(v.rationaleVi),
  };
}
/** Maps the supplied two text packs without rewriting content, stable IDs, answer IDs or UTF-16 offsets.
 * AI review is accepted by the owner's 2026-12-06 instruction. Source license=null stays null;
 * this integration does not invent a third-party license or a human reviewer.
 */
export function mapBundledLearningContent(
  starterInput: unknown,
  fullInput: unknown,
): { catalog: ContentCatalog; placement: PlacementDefinition } {
  const starter = object(starterInput);
  const full = object(fullInput);
  for (const p of [starter, full])
    if (
      p.schemaVersion !== 1 ||
      p.targetLanguage !== 'en' ||
      p.explanationLanguage !== 'vi' ||
      p.catalogVersion !== starter.catalogVersion
    )
      throw new Error('incompatibleContentPack');
  const source = object(starter.provenance);
  if (source.reviewStatus !== 'ai-reviewed')
    throw new Error('unreviewedBundledContent');
  const provenance: Provenance = {
    author: string(source.sourceName),
    sourceUrl: string(source.referenceUrl),
    accessedAt: '2026-12-06',
    license: source.license === null ? null : string(source.license),
    attribution: string(source.attribution),
    review: 'ai-reviewed',
    reviewer: string(source.reviewer),
    reviewedAt: string(source.reviewedAt),
  };
  const sourceLessons = [...list(starter.lessons), ...list(full.lessons)].sort(
    (a, b) => string(a.lessonId).localeCompare(string(b.lessonId)),
  );
  const sourceDecks = [...list(starter.decks), ...list(full.decks)];
  if (sourceLessons.length !== 30 || sourceDecks.length !== 10)
    throw new Error('incompleteBundledContent');
  const rawCatalog: unknown = {
    schemaVersion: 1,
    catalogVersion: string(starter.catalogVersion),
    lessons: sourceLessons.map((l, order) =>
      mapSourceLesson(l, provenance, order),
    ),
    decks: sourceDecks.map(d => mapSourceDeck(d, provenance)),
  };
  validateCatalog(rawCatalog);
  const test = object(starter.placement);
  const rawPlacement: unknown = {
    version: version(test.testVersion),
    provenance,
    questions: list(test.items).map(q => question(q, q.band)),
  };
  validatePlacement(rawPlacement);
  return { catalog: rawCatalog, placement: rawPlacement };
}

/** Shared field mapping for bundled and individually verified Assets JSON; callers own provenance and wire validation. */
export function mapSourceLesson(
  l: Record<string, unknown>,
  provenance: Provenance,
  order: number,
) {
  return {
    id: string(l.lessonId),
    version: version(l.version),
    level: l.level,
    topic: topics(l.topicIds)[0],
    topicIds: topics(l.topicIds),
    order,
    title: string(l.title),
    descriptionVi: string(l.descriptionVi),
    sourceText: string(l.sourceText),
    provenance,
    translations: list(l.segments).map(s => ({
      id: string(s.segmentId),
      start: s.startOffset,
      end: s.endOffset,
      source: string(s.text),
      translationVi: string(s.translationVi),
    })),
    words: list(l.suggestedWords).map(w => word(w, provenance.attribution)),
    quiz: list(l.quiz).map(q => question(q, l.level)),
  };
}
export function mapSourceDeck(
  d: Record<string, unknown>,
  provenance: Provenance,
) {
  return {
    id: string(d.deckId),
    version: version(d.version),
    title: string(d.title),
    level: d.level,
    topic: topics(d.topicIds)[0],
    entries: list(d.entries).map(e => word(e, provenance.attribution)),
    provenance,
  };
}
