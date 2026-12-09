import { localApp } from '@/di/local-app';
import { useCallback, useRef, useState } from 'react';
import {
  useFocusEffect,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import type {
  LessonDefinition,
  LessonProgress,
} from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useOfficialCatalog } from '@/presentation/features/learning/use-official-catalog';
import { useDownloadJob } from '@/presentation/features/learning/use-download-job';

/** Resolves the displayed lesson from its ID and opens the user's existing Material on retry. */
export function useLessonDetail(lessonId: string) {
  const navigation = useNavigation();
  const { lessons } = useLearning();
  const catalog = useOfficialCatalog(),
    downloads = useDownloadJob();
  const metadata = catalog.entries.find(
    i => i.kind === 'lesson' && i.id === lessonId,
  );
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const load = () => {
        const token = ++generation.current;
        setError(false);
        Promise.all([localApp.learningLesson(lessonId), lessons.progress()])
          .then(([definition, p]) => {
            if (token === generation.current) {
              setLesson(definition);
              setProgress(p.find(l => l.lessonId === lessonId) ?? null);
            }
          })
          .catch(() => {
            if (token === generation.current) setError(true);
          });
      };
      load();
      const unsubscribe = catalog.items.subscribe(load);
      return () => {
        generation.current++;
        unsubscribe();
      };
    }, [lessons, lessonId, catalog.items]),
  );
  usePreventRemove(busy, () => {});
  async function start(separateVersion = false) {
    if (!separateVersion && progress && !progress.unavailable) {
      navigation.navigate('Reader', { materialId: progress.materialId });
      return;
    }
    if (!lesson || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    const token = generation.current;
    try {
      const materialId = await lessons.open(lesson, separateVersion);
      if (token === generation.current)
        navigation.navigate('Reader', { materialId });
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      pending.current = false;
      if (token === generation.current) setBusy(false);
    }
  }
  return {
    lesson,
    progress,
    error,
    busy,
    metadata,
    job: downloads.job,
    start: () => start(),
    startNew: () => start(true),
    back: navigation.goBack,
    download: () =>
      navigation.navigate('LearningDownloads', {
        itemKey: `lesson:${lessonId}`,
      }),
    manage: () => navigation.navigate('LearningDownloads'),
  };
}
