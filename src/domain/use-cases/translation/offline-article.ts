import type { ReaderDocument } from '@/domain/entities/reader/reader';
import type {
  LanguagePair,
  SegmentTranslation,
} from '@/domain/entities/translation/translation';
import type {
  TranslationDraft,
  TranslationResult,
} from '@/domain/repositories/translation-repository';
import type { createOfflineTranslation } from './offline-translation';
import type { OfflineTranslationError } from '@/domain/services/offline-translation';

/** One sentence at a time with durable partial progress. The caller owns confirmation
 * for replacing saved snapshots. Repository revision/content-version guards arbitrate
 * edits during inference; cancellation never removes an already committed translation.
 */
export async function runOfflineArticleTranslation({
  document,
  existing,
  pair,
  replaceConfirmed = false,
  service,
  signal,
  canPublish,
  save,
  onSaved,
  onProgress,
  catalogSegmentIds = new Set<string>(),
  priority = 'article',
}: {
  document: ReaderDocument;
  existing: ReadonlyMap<string, SegmentTranslation>;
  pair: LanguagePair;
  replaceConfirmed?: boolean;
  catalogSegmentIds?: ReadonlySet<string>;
  priority?: 'interactive' | 'article';
  service: ReturnType<typeof createOfflineTranslation>;
  signal: AbortSignal;
  canPublish: () => boolean;
  save: (
    input: TranslationDraft,
  ) => Promise<TranslationResult<SegmentTranslation>>;
  onSaved: (value: SegmentTranslation) => void;
  onProgress: (done: number, total: number) => void;
}): Promise<{
  completed: number;
  total: number;
  error?: OfflineTranslationError;
  persistFailed?: boolean;
}> {
  // Snapshot text and IDs: callers may refresh their document while a job is running.
  const targets = document.segments
    .filter(
      segment =>
        replaceConfirmed ||
        (!existing.has(segment.id) && !catalogSegmentIds.has(segment.id)),
    )
    .map(segment => ({ ...segment }));
  const originals = new Map(existing);
  let completed = 0;
  const result = () => ({ completed, total: targets.length });
  const canceled = () => signal.aborted || !canPublish();
  onProgress(0, targets.length);
  for (const segment of targets) {
    if (canceled()) return { ...result(), error: { code: 'cancelled' } };
    const translated = await service.translate(
      { ...pair, text: segment.text },
      signal,
      priority,
    );
    if (canceled()) return { ...result(), error: { code: 'cancelled' } };
    if (translated.kind === 'left')
      return { ...result(), error: translated.error };
    const { metadata, output } = translated.value;
    const saved = await save({
      materialId: document.id,
      contentVersion: document.contentVersion,
      segmentId: segment.id,
      origin: 'ai',
      provider: metadata.provider,
      model: metadata.model,
      text: output.translatedText,
      original: originals.get(segment.id) ?? null,
    });
    if (saved.kind === 'left') return { ...result(), persistFailed: true };
    completed++;
    if (!canceled()) {
      onSaved(saved.value);
      onProgress(completed, targets.length);
    }
  }
  return canceled() ? { ...result(), error: { code: 'cancelled' } } : result();
}
