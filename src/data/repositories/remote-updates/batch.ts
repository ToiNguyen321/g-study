import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type {
  BatchRepository,
  DownloadJob,
} from '@/domain/remote-updates/batch';
import {
  integer,
  list,
  object,
  parseManifest,
  text,
} from '@/domain/remote-updates/contract';
import { parseStoredItem } from '@/domain/remote-updates/item-metadata';
import type {
  DownloadPlan,
  DownloadTransfer,
} from '@/domain/remote-updates/planner';
import { isLearningLevel } from '@/domain/learning/content';

/** Decode persisted job metadata before allowing any resumed request; payload URLs still pass the native origin boundary. */
function decodeJob(raw: string): DownloadJob {
  if (raw.length > 8 * 1024 * 1024) throw new Error('invalidJob');
  const job = object(JSON.parse(raw)),
    plan = object(job.plan),
    scope = object(plan.scope),
    selection = object(plan.selection);
  const manifest = parseManifest(JSON.stringify(job.manifest));
  if (
    plan.catalogHash !== manifest.learningContent.sha256 ||
    plan.revision !== manifest.revision
  )
    throw new Error('invalidJob');
  const levels = list(selection.levels, 5).map(level => {
    if (!isLearningLevel(level)) throw new Error('invalid');
    return level;
  });
  const kinds = list(selection.kinds, 2).map(kind => {
    if (kind !== 'lesson' && kind !== 'deck') throw new Error('invalid');
    return kind;
  });
  const items = list(plan.items).map(item =>
    parseStoredItem(JSON.stringify(item)),
  );
  const transfers: DownloadTransfer[] = list(plan.transfers).map(value => {
    const t = object(value);
    if (t.kind === 'item')
      return { kind: 'item', item: parseStoredItem(JSON.stringify(t.item)) };
    if (t.kind !== 'pack') throw new Error('invalid');
    const pack = object(t.pack),
      descriptor = manifest.learningContent.packs?.find(
        p => p.id === pack.id && p.sha256 === pack.sha256,
      );
    if (!descriptor) throw new Error('invalid');
    return {
      kind: 'pack',
      pack: descriptor,
      members: list(t.members).map(i => parseStoredItem(JSON.stringify(i))),
      missing: list(t.missing).map(i => parseStoredItem(JSON.stringify(i))),
    };
  });
  const state = job.state;
  if (
    state !== 'running' &&
    state !== 'paused' &&
    state !== 'partial' &&
    state !== 'ready' &&
    state !== 'canceled'
  )
    throw new Error('invalidJob');
  const outcomes: DownloadJob['outcomes'] = {};
  for (const [key, value] of Object.entries(object(job.outcomes))) {
    if (value !== 'ready' && value !== 'error') throw new Error('invalid');
    outcomes[key] = value;
  }
  const decodedPlan: DownloadPlan = {
    revision: integer(plan.revision),
    catalogHash: text(plan.catalogHash, 64),
    scope: {
      ownerId: text(scope.ownerId, 100),
      languageProfileId: text(scope.languageProfileId, 100),
    },
    selection: {
      levels,
      kinds,
      topics: list(selection.topics, 100).map(t => text(t, 100)),
    },
    items,
    transfers,
    networkBytes: integer(plan.networkBytes, 0),
    stagingBytes: integer(plan.stagingBytes, 0),
    lessons: integer(plan.lessons, 0),
    decks: integer(plan.decks, 0),
    entries: integer(plan.entries, 0),
  };
  return {
    id: text(job.id, 100),
    plan: decodedPlan,
    manifest,
    state,
    phase:
      job.phase === 'verifying' || job.phase === 'installing'
        ? job.phase
        : 'downloading',
    outcomes,
    bytes: integer(job.bytes, 0, decodedPlan.networkBytes),
    error: job.error === null ? null : text(job.error, 100),
  };
}
export function createBatchRepository(db: SqliteDatabase): BatchRepository {
  return {
    async read() {
      const { rows } = await db.execute(
        'SELECT snapshot FROM remote_download_job WHERE singleton=1',
      );
      if (typeof rows[0]?.snapshot !== 'string') return null;
      try {
        return decodeJob(rows[0].snapshot);
      } catch {
        return null;
      }
    },
    async save(job) {
      await db.execute(
        'INSERT INTO remote_download_job(singleton,snapshot) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET snapshot=excluded.snapshot',
        [JSON.stringify(job)],
      );
    },
  };
}
