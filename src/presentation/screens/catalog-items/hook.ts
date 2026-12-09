import { useDebouncedSearch } from '@/presentation/hooks/use-debounced-search';
import { useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { LearningLevel } from '@/domain/learning/content';
import type {
  CatalogEntry,
  ContentStatus,
} from '@/domain/remote-updates/catalog';
import { useOfficialCatalog } from '@/presentation/features/learning/use-official-catalog';
import { useDownloadJob } from '@/presentation/features/learning/use-download-job';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
export type CatalogItemEntry = {
  kind: 'lesson' | 'deck';
  level?: LearningLevel;
  topic?: string;
};
/** Route owns level/kind. This screen owns only query, status, order and page; Back preserves them while opening a detail. */
export function useCatalogItems(entry: CatalogItemEntry) {
  const data = useOfficialCatalog(),
    downloads = useDownloadJob(),
    navigation = useNavigation();
  const [query, setQuery] = useState('');
  const search = useDebouncedSearch(query);
  const [status, setStatus] = useState<ContentStatus | null>(null),
    [nameSort, setNameSort] = useState(false),
    [topic, setTopic] = useState<string | null>(entry.topic ?? null),
    [requestedPage, setPage] = useState(1);
  const filtered = useMemo(
    () =>
      data.entries
        .filter(
          i =>
            i.kind === entry.kind &&
            (!entry.level || i.level === entry.level) &&
            (!topic || i.topicIds.includes(topic)) &&
            (!status || i.status === status) &&
            `${i.title} ${i.topicIds.join(' ')} ${i.topicIds
              .map(learningTopicLabel)
              .join(' ')}`
              .toLocaleLowerCase()
              .includes(search.trim().toLocaleLowerCase()),
        )
        .sort((a, b) =>
          nameSort
            ? a.title.localeCompare(b.title)
            : a.order - b.order || a.key.localeCompare(b.key),
        ),
    [data.entries, entry.kind, entry.level, topic, status, search, nameSort],
  );
  const pageSize = 20,
    pageCount = Math.max(1, Math.ceil(filtered.length / pageSize)),
    page = Math.min(requestedPage, pageCount);
  useEffect(() => {
    setPage(1);
  }, [search, status, nameSort, topic]);
  return {
    ...data,
    ...downloads,
    kind: entry.kind,
    level: entry.level,
    topic,
    topics: [
      ...new Set(
        data.entries
          .filter(
            i =>
              i.kind === entry.kind &&
              (!entry.level || i.level === entry.level),
          )
          .flatMap(i => i.topicIds),
      ),
    ].sort((a, b) =>
      learningTopicLabel(a).localeCompare(learningTopicLabel(b)),
    ),
    query,
    setQuery,
    status,
    nameSort,
    filtered,
    page,
    pageCount,
    pageItems: filtered.slice((page - 1) * pageSize, page * pageSize),
    applyFilters(
      nextStatus: ContentStatus | null,
      nextSort: boolean,
      nextTopic: string | null,
    ) {
      setStatus(nextStatus);
      setNameSort(nextSort);
      setTopic(nextTopic);
    },
    changePage(value: number) {
      if (Number.isSafeInteger(value))
        setPage(Math.max(1, Math.min(value, pageCount)));
    },
    reset() {
      setTopic(null);
      setQuery('');
      setStatus(null);
      setNameSort(false);
    },
    back: navigation.goBack,
    downloadableCount: filtered.filter(
      i => i.remote && i.status !== 'downloaded',
    ).length,
    manage: () => navigation.navigate('LearningDownloads'),
    download: (item?: CatalogEntry) =>
      navigation.navigate(
        'LearningDownloads',
        item
          ? { itemKey: item.key, level: item.level }
          : { level: entry.level, topic: topic ?? undefined },
      ),
    open(item: CatalogEntry) {
      if (item.kind === 'lesson')
        navigation.navigate('LessonDetail', { lessonId: item.id });
      else navigation.navigate('OfficialDeck', { deckId: item.id });
    },
  };
}
