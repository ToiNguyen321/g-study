import { mapBundledLearningContent } from './map-bundled-content';

let pending: Promise<ReturnType<typeof mapBundledLearningContent>> | undefined;
/** Lazy, local-only content load. Both supplied text packs are bundled; no resource download is required. */
export function loadBundledLearningContent() {
  pending ??= Promise.resolve()
    .then(() => {
      const starter: unknown = require('../../../../resources/learning-content/packs/starter-draft.json');
      const full: unknown = require('../../../../resources/learning-content/packs/full-draft.json');
      return mapBundledLearningContent(starter, full);
    })
    .catch(error => {
      pending = undefined;
      throw error;
    });
  return pending;
}
/** All 30 lessons and 10 decks are immediately available offline after the first local read. */
export async function bundledLearningCatalog() {
  return (await loadBundledLearningContent()).catalog;
}
/** The complete fixed 25-question bank is local and needs no provider/key/model. */
export async function bundledPlacement() {
  return (await loadBundledLearningContent()).placement;
}
