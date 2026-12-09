import type {
  ContentCatalog,
  LearningLevel,
  LessonProgress,
} from '@/domain/learning/content';
import type { RemoteCatalog, RemoteItem } from './contract';

export type ContentStatus = 'downloaded' | 'missing' | 'update';
export type CatalogEntry = {
  key: string;
  id: string;
  kind: 'lesson' | 'deck';
  title: string;
  level: LearningLevel;
  topicIds: string[];
  count: number;
  order: number;
  status: ContentStatus;
  version: number;
  remote: RemoteItem | null;
  bundled: boolean;
  retired: boolean;
  materialId?: string;
};
export type ContentSelection = {
  levels: LearningLevel[];
  kinds: ('lesson' | 'deck')[];
  topics: string[];
};
export const contentKey = (item: Pick<RemoteItem, 'kind' | 'id'>) =>
  `${item.kind}:${item.id}`;

/** Join small metadata projections. Official payloads and personal snapshots are never loaded to search/filter a list. */
export function projectCatalog(
  bundled: ContentCatalog,
  remote: RemoteCatalog | null,
  registry: RemoteItem[],
  progress: LessonProgress[],
): CatalogEntry[] {
  const entries = new Map<string, CatalogEntry>();
  for (const lesson of bundled.lessons)
    entries.set(`lesson:${lesson.id}`, {
      key: `lesson:${lesson.id}`,
      id: lesson.id,
      kind: 'lesson',
      title: lesson.title,
      level: lesson.level,
      topicIds: lesson.topicIds ?? [lesson.topic],
      count: lesson.sourceText.trim().split(/\s+/).length,
      order: lesson.order,
      status: 'downloaded',
      version: Number(lesson.version),
      remote: null,
      bundled: true,
      retired: false,
    });
  for (const [order, deck] of bundled.decks.entries())
    entries.set(`deck:${deck.id}`, {
      key: `deck:${deck.id}`,
      id: deck.id,
      kind: 'deck',
      title: deck.title,
      level: deck.level,
      topicIds: [deck.topic],
      count: deck.entries.length,
      order,
      status: 'downloaded',
      version: Number(deck.version),
      remote: null,
      bundled: true,
      retired: false,
    });
  const installed = new Map<string, RemoteItem>();
  for (const item of registry) {
    const key = contentKey(item),
      old = installed.get(key);
    if (!old || old.version < item.version) installed.set(key, item);
  }
  for (const [order, item] of (remote?.items ?? []).entries()) {
    const key = contentKey(item),
      local = entries.get(key),
      cached = installed.get(key);
    const version = Math.max(local?.version ?? 0, cached?.version ?? 0);
    entries.set(key, {
      key,
      ...item,
      remote: item,
      order: local?.order ?? 1000 + order,
      bundled: local?.bundled ?? false,
      retired: false,
      status:
        version >= item.version
          ? 'downloaded'
          : version > 0
          ? 'update'
          : 'missing',
    });
    installed.delete(key);
  }
  for (const item of installed.values()) {
    const key = contentKey(item);
    if (!entries.has(key))
      entries.set(key, {
        ...item,
        key,
        remote: item,
        order: 100000,
        bundled: false,
        retired: !!remote,
        status: 'downloaded',
      });
  }
  return [...entries.values()].map(entry => ({
    ...entry,
    materialId:
      entry.kind === 'lesson'
        ? progress.find(p => p.lessonId === entry.id && !p.unavailable)
            ?.materialId
        : undefined,
  }));
}
export function matchesSelection(
  item: Pick<CatalogEntry, 'level' | 'kind' | 'topicIds'>,
  selection: ContentSelection,
) {
  return (
    selection.levels.includes(item.level) &&
    selection.kinds.includes(item.kind) &&
    (!selection.topics.length ||
      item.topicIds.some(topic => selection.topics.includes(topic)))
  );
}
/** Unknown download level is a suggestion only; it never writes the learner's placement preference. */
export function initialSelection(
  items: CatalogEntry[],
  confirmed: LearningLevel | null,
  entry?: { level?: LearningLevel; topic?: string; all?: boolean },
): ContentSelection {
  const suggested =
    confirmed ?? (items.some(i => i.level === 'A2') ? 'A2' : 'A1');
  return {
    levels: entry?.all
      ? ['A1', 'A2', 'B1', 'B2', 'C1']
      : [entry?.level ?? suggested],
    kinds: ['lesson', 'deck'],
    topics: entry?.topic ? [entry.topic] : [],
  };
}
