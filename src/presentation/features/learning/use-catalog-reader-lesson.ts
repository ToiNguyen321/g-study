import { useEffect, useState } from 'react';

import type { LessonDefinition } from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';

/** Loads the catalog snapshot for the current Reader document, if it still matches its source. */
export function useCatalogReaderLesson(
  materialId: string,
  contentVersion: number | undefined,
) {
  const { lessons } = useLearning();
  const [snapshot, setSnapshot] = useState<{
    source: typeof lessons;
    materialId: string;
    contentVersion: number;
    lesson: LessonDefinition | null;
  } | null>(null);

  useEffect(() => {
    if (contentVersion === undefined) return;
    let active = true;
    lessons
      .forReader(materialId)
      .then(lesson => {
        if (active) {
          setSnapshot({ source: lessons, materialId, contentVersion, lesson });
        }
      })
      .catch(() => {
        // Catalog extras are optional. Reader can still open the personal document.
      });
    return () => {
      active = false;
    };
  }, [contentVersion, lessons, materialId]);

  return snapshot?.source === lessons &&
    snapshot.materialId === materialId &&
    snapshot.contentVersion === contentVersion
    ? snapshot.lesson
    : null;
}
