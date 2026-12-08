import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type { LessonDefinition } from '@/domain/learning/content';
import type { ReaderRepository } from '@/domain/repositories/reader-repository';
import { unavailableOfflineDictionary } from '@/domain/services/offline-dictionary';
import type { OfflineDictionary } from '@/domain/services/offline-dictionary';

import { explainContextBaseline } from './baseline';
import type { ContextBaselineResult, ContextRequest } from './baseline';

export type ReaderContextRequest = {
  location: ReaderLocation;
  request: ContextRequest;
};

/** Resolve the current scoped occurrence before using any editorial/dictionary
 * data. A stale selection cannot borrow a matching sentence from a newer source.
 * Dictionary I/O stays lazy: exact editorial results work without an installed pack.
 */
export async function explainReaderContext(
  input: ReaderContextRequest,
  reader: Pick<ReaderRepository, 'read'>,
  lessonForReader: (materialId: string) => Promise<LessonDefinition | null>,
  dictionary: () => Promise<OfflineDictionary>,
  signal: AbortSignal,
): Promise<ContextBaselineResult> {
  if (signal.aborted) return { kind: 'cancelled' };
  const document = await reader.read(input.location.materialId);
  if (signal.aborted) return { kind: 'cancelled' };
  if (
    document.kind !== 'right' ||
    document.value.contentVersion !== input.location.contentVersion ||
    !document.value.segments.some(
      segment =>
        segment.id === input.location.segmentId &&
        segment.text === input.request.context,
    )
  )
    return { kind: 'unavailable' };
  const lesson = await lessonForReader(input.location.materialId).catch(
    () => null,
  );
  if (signal.aborted) return { kind: 'cancelled' };
  const editorial = await explainContextBaseline(
    input.request,
    unavailableOfflineDictionary,
    lesson,
    signal,
  );
  if (signal.aborted) return { kind: 'cancelled' };
  if (editorial.kind === 'catalog' || editorial.kind === 'invalidInput')
    return editorial;
  const lookup = await dictionary().catch(() => unavailableOfflineDictionary);
  return explainContextBaseline(input.request, lookup, lesson, signal);
}
