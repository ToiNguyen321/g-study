import type { MaterialScope } from '@/domain/entities/material/material';
import type { LearningPack, RemoteItem, UpdateManifest } from './contract';
import type { CatalogEntry, ContentSelection } from './catalog';
import { contentKey, matchesSelection } from './catalog';

export type DownloadTransfer =
  | { kind: 'item'; item: RemoteItem }
  | {
      kind: 'pack';
      pack: LearningPack;
      members: RemoteItem[];
      missing: RemoteItem[];
    };
export type DownloadPlan = {
  revision: number;
  catalogHash: string;
  scope: MaterialScope;
  selection: ContentSelection;
  items: RemoteItem[];
  transfers: DownloadTransfer[];
  networkBytes: number;
  stagingBytes: number;
  lessons: number;
  decks: number;
  entries: number;
};

/** Deterministic snapshot: never import outside selection, never silently replace a confirmed plan with a larger fallback. */
export function planDownloads(
  manifest: UpdateManifest,
  catalog: CatalogEntry[],
  selection: ContentSelection,
  scope: MaterialScope,
  canUnpack: boolean,
): DownloadPlan {
  const chosen = catalog.filter(
    i => !i.retired && matchesSelection(i, selection),
  );
  const items = chosen.flatMap(i =>
    i.remote && i.status !== 'downloaded' ? [i.remote] : [],
  );
  const transfers: DownloadTransfer[] = [];
  const remaining = new Map(items.map(i => [contentKey(i), i]));
  const candidates =
    canUnpack && !selection.topics.length
      ? manifest.learningContent.packs ?? []
      : [];
  const options = candidates
    .map(pack => {
      const members = catalog.flatMap(i =>
        i.remote &&
        (pack.level === 'all' || i.level === pack.level) &&
        (pack.kind === 'all' || i.kind === pack.kind)
          ? [i]
          : [],
      );
      const missing = members.flatMap(i =>
        remaining.has(i.key) ? [remaining.get(i.key)!] : [],
      );
      const saving =
        missing.reduce((n, item) => n + item.download.byteLength, 0) -
        pack.byteLength;
      return { pack, members, missing, saving };
    })
    .filter(
      option =>
        option.saving > 0 &&
        option.members.length === option.pack.itemCount &&
        option.members.every(i => matchesSelection(i, selection)) &&
        option.pack.catalogSha256 === manifest.learningContent.sha256,
    )
    .sort((a, b) => b.saving - a.saving || a.pack.id.localeCompare(b.pack.id));
  for (const option of options) {
    const missing = option.missing.filter(i => remaining.has(contentKey(i)));
    if (
      missing.reduce((n, i) => n + i.download.byteLength, 0) <=
      option.pack.byteLength
    )
      continue;
    transfers.push({
      kind: 'pack',
      pack: option.pack,
      members: option.members.map(i => i.remote!),
      missing,
    });
    missing.forEach(i => remaining.delete(contentKey(i)));
  }
  for (const item of remaining.values()) transfers.push({ kind: 'item', item });
  const networkBytes = transfers.reduce(
    (n, t) =>
      n + (t.kind === 'item' ? t.item.download.byteLength : t.pack.byteLength),
    0,
  );
  const stagingBytes =
    transfers.reduce(
      (n, t) =>
        Math.max(
          n,
          t.kind === 'item'
            ? t.item.download.byteLength * 4
            : t.pack.byteLength + t.pack.uncompressedByteLength * 4,
        ),
      0,
    ) + (items.length ? 1024 * 1024 : 0);
  return {
    revision: manifest.revision,
    catalogHash: manifest.learningContent.sha256,
    scope: { ...scope },
    selection: {
      levels: [...selection.levels],
      kinds: [...selection.kinds],
      topics: [...selection.topics],
    },
    items: JSON.parse(JSON.stringify(items)),
    transfers: JSON.parse(JSON.stringify(transfers)),
    networkBytes,
    stagingBytes,
    lessons: items.filter(i => i.kind === 'lesson').length,
    decks: items.filter(i => i.kind === 'deck').length,
    entries: items
      .filter(i => i.kind === 'deck')
      .reduce((n, i) => n + i.count, 0),
  };
}
