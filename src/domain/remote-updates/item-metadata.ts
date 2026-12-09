import {
  identity,
  integer,
  list,
  object,
  relativePath,
  text,
  updateLimits,
} from './contract';
import type { RemoteItem } from './contract';
import { isLearningLevel } from '@/domain/learning/content';

/** Persisted projection contains only descriptor metadata, keeping large payloads out of list rendering. */
export function parseStoredItem(raw: unknown): RemoteItem {
  if (typeof raw !== 'string') throw new Error('invalid');
  const item = object(JSON.parse(raw)),
    download = object(item.download);
  if (
    (item.kind !== 'lesson' && item.kind !== 'deck') ||
    !isLearningLevel(item.level) ||
    typeof download.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(download.sha256)
  )
    throw new Error('invalid');
  const topics = list(item.topicIds, 20).map(identity);
  if (!topics.length) throw new Error('invalid');
  return {
    id: identity(item.id),
    kind: item.kind,
    version: integer(item.version),
    level: item.level,
    title: text(item.title, 120),
    topicIds: topics,
    descriptionVi: item.kind === 'lesson' ? text(item.descriptionVi) : '',
    count: integer(item.count, 1, 30000),
    download: {
      path: relativePath(download.path),
      byteLength: integer(download.byteLength, 1, updateLimits.item),
      sha256: download.sha256,
    },
  };
}
