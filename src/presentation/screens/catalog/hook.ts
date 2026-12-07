import { localApp } from '@/di/local-app';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type {
  ContentCatalog,
  LearningLevel,
  LessonProgress,
} from '@/domain/learning/content';
import { useLearning } from '@/presentation/features/learning/use-learning';

/** Catalog filters stay in the mounted Library scope; refresh only reads local state. */
export function useCatalog() {
  const navigation = useNavigation();
  const { lessons, placement, scope } = useLearning();
  const [deckCopies, setDeckCopies] = useState<
    Awaited<ReturnType<typeof localApp.catalogDeckCopies>>
  >([]);
  const initializedLevel = useRef(false);
  const [catalog, setCatalog] = useState<ContentCatalog | null>(null);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [level, setLevel] = useState<LearningLevel | null>(null);
  const [topic, setTopic] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  // A retry invalidates reads from the previous render before focus-effect cleanup runs.
  const latestRevision = useRef(revision);
  latestRevision.current = revision;
  const retry = useCallback(() => refresh(v => v + 1), []);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setError(false);
      setLoading(true);
      setDeckCopies([]);
      Promise.all([
        localApp.learningCatalog(),
        lessons.progress(),
        placement.level(),
        localApp.catalogDeckCopies(scope),
      ])
        .then(([c, p, preference, copies]) => {
          if (active && revision === latestRevision.current) {
            setCatalog(c);
            setDeckCopies(copies);
            setProgress(p);
            if (!initializedLevel.current) {
              setLevel(preference?.level ?? null);
              initializedLevel.current = true;
            }
          }
        })
        .catch(() => {
          if (active && revision === latestRevision.current) setError(true);
        })
        .finally(() => {
          if (active && revision === latestRevision.current) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, [lessons, placement, scope, revision]),
  );
  const filtered = useMemo(
    () =>
      catalog?.lessons.filter(
        l =>
          (!level || l.level === level) &&
          (!topic || l.topic === topic) &&
          `${l.title} ${l.topic} ${l.level}`
            .toLocaleLowerCase()
            .includes(query.trim().toLocaleLowerCase()),
      ) ?? [],
    [catalog, level, topic, query],
  );
  return {
    catalog,
    deckCopies,
    progress,
    filtered,
    level,
    setLevel,
    topic,
    setTopic,
    query,
    setQuery,
    error,
    loading,
    topics: [...new Set(catalog?.lessons.map(l => l.topic))],
    reset: () => {
      setLevel(null);
      setTopic(null);
      setQuery('');
    },
    retry,
    open: (lessonId: string) =>
      navigation.navigate('LessonDetail', { lessonId }),
    deck: (catalogDeckId: string) => {
      if (loading || error) return;
      const copy = deckCopies.find(
        item => item.catalogDeckId === catalogDeckId,
      );
      if (!copy) navigation.navigate('VocabularyImport', { catalogDeckId });
      else if (copy.unavailable) navigation.navigate('VocabularyDecks');
      else
        navigation.navigate('VocabularyDeckDetail', {
          deckId: copy.deckId,
          title: copy.name,
        });
    },
  };
}
