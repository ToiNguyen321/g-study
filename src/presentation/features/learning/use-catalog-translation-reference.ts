import { useEffect, useState } from 'react';

import type { ReaderLocation } from '@/domain/entities/reader/reader';
import { useReader } from '@/presentation/hooks/use-reader';

import { useCatalogReaderLesson } from './use-catalog-reader-lesson';

/** Read-only editorial preview. The catalog snapshot owns this text, so it must
 * never be inserted into F04 as a synthetic manual/AI translation. Matches the
 * actual Reader segment ID/order and source before exposing the reference.
 */
export function useCatalogTranslationReference(
  location: ReaderLocation,
  source: string,
) {
  const reader = useReader();
  const lesson = useCatalogReaderLesson(
    location.materialId,
    location.contentVersion,
  );
  const [reference, setReference] = useState<{
    lesson: typeof lesson;
    segmentId: string;
    source: string;
    text: string;
  } | null>(null);
  useEffect(() => {
    if (!lesson) return;
    let active = true;
    reader
      .read(location.materialId)
      .then(document => {
        if (
          !active ||
          document.kind !== 'right' ||
          document.value.contentVersion !== location.contentVersion
        )
          return;
        const index = document.value.segments.findIndex(
          segment => segment.id === location.segmentId,
        );
        const entry = lesson.translations[index];
        if (entry?.source === source)
          setReference({
            lesson,
            segmentId: location.segmentId,
            source,
            text: entry.translationVi,
          });
      })
      .catch(() => {
        // Optional preview only. The mutation repository still enforces source/revision.
      });
    return () => {
      active = false;
    };
  }, [
    lesson,
    reader,
    location.materialId,
    location.contentVersion,
    location.segmentId,
    source,
  ]);
  return reference?.lesson === lesson &&
    reference.segmentId === location.segmentId &&
    reference.source === source
    ? reference.text
    : null;
}
