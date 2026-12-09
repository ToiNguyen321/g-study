import type { Provenance } from '@/domain/learning/content';
import { validateCatalog } from '@/domain/learning/validator';
import {
  assetsRoot,
  object,
  relativePath,
  text,
  verifyDownload,
} from '@/domain/remote-updates/contract';
import type { RemoteItem } from '@/domain/remote-updates/contract';
import {
  mapSourceDeck,
  mapSourceLesson,
} from '@/data/repositories/learning/map-bundled-content';

/** Adapt only a fully verified published item. Editorial provenance stays separate from personal translations and cards. */
export function mapRemoteItem(
  raw: string,
  item: RemoteItem,
  sourceUrl: string,
  at: string,
) {
  verifyDownload(raw, item.download);
  const v = object(JSON.parse(raw)),
    p = object(v.provenance);
  if (
    (item.kind === 'lesson' ? v.lessonId : v.deckId) !== item.id ||
    v.version !== item.version ||
    v.level !== item.level ||
    v.title !== item.title ||
    JSON.stringify(v.topicIds) !== JSON.stringify(item.topicIds) ||
    p.rightsStatus !== 'confirmed' ||
    p.releaseEligible !== true ||
    (p.reviewStatus !== 'approved' && p.reviewStatus !== 'ai-reviewed')
  )
    throw new Error('invalidItem');
  if (!sourceUrl.startsWith(assetsRoot)) throw new Error('invalidSource');
  relativePath(sourceUrl.slice(assetsRoot.length));
  const provenance: Provenance = {
    author: text(p.sourceName),
    sourceUrl,
    accessedAt: at,
    license: text(p.license, 4000),
    attribution: text(p.attribution),
    review: p.reviewStatus,
    reviewer: text(p.reviewer),
    reviewedAt: text(p.reviewedAt, 40),
  };
  const catalog: unknown = {
    schemaVersion: 1,
    catalogVersion: 'remote',
    lessons:
      item.kind === 'lesson' ? [mapSourceLesson(v, provenance, 1000)] : [],
    decks: item.kind === 'deck' ? [mapSourceDeck(v, provenance)] : [],
  };
  validateCatalog(catalog);
  if (item.kind === 'lesson') {
    const lesson = catalog.lessons[0];
    if (
      lesson.sourceText.trim().split(/\s+/).length !== item.count ||
      new Set(lesson.translations.map(s => s.id)).size !==
        lesson.translations.length ||
      lesson.words.some(
        w =>
          w.sourceSegmentId &&
          !lesson.translations.some(s => s.id === w.sourceSegmentId),
      )
    )
      throw new Error('invalidItem');
    return lesson;
  }
  if (catalog.decks[0].entries.length !== item.count)
    throw new Error('invalidItem');
  return catalog.decks[0];
}
