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

/** Resolves the displayed lesson from its ID and opens the user's existing Material on retry. */
export function useLessonDetail(lessonId: string) {
  const navigation = useNavigation();
  const { lessons } = useLearning();
  const [lesson, setLesson] = useState<LessonDefinition | null>(null);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const generation = useRef(0);
  useFocusEffect(
    useCallback(() => {
      const token = ++generation.current;
      setError(false);
      Promise.all([localApp.learningCatalog(), lessons.progress()])
        .then(([c, p]) => {
          if (token === generation.current) {
            setLesson(c.lessons.find(l => l.id === lessonId) ?? null);
            setProgress(p.find(l => l.lessonId === lessonId) ?? null);
          }
        })
        .catch(() => {
          if (token === generation.current) setError(true);
        });
      return () => {
        generation.current++;
      };
    }, [lessons, lessonId]),
  );
  usePreventRemove(busy, () => {});
  async function start() {
    if (!lesson || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(false);
    const token = generation.current;
    try {
      const materialId = await lessons.open(lesson);
      if (token === generation.current)
        navigation.navigate('Reader', { materialId });
    } catch {
      if (token === generation.current) setError(true);
    } finally {
      pending.current = false;
      if (token === generation.current) setBusy(false);
    }
  }
  return { lesson, progress, error, busy, start, back: navigation.goBack };
}
