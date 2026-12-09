import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { validateCatalog } from '@/domain/learning/validator';
import { identity, itemUrl } from '@/domain/remote-updates/contract';
import type {
  RemoteItem,
  UpdateManifest,
} from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import type { MaterialScope } from '@/domain/entities/material/material';
import { assertLearningScope } from '@/data/repositories/learning/placement';
import { commitOfficialItem } from './item-commit';
import type { LearningPackSource } from '@/domain/remote-updates/pack';
import type { DownloadTransfer } from '@/domain/remote-updates/planner';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import { parseStoredItem } from '@/domain/remote-updates/item-metadata';
import { mapRemoteItem } from './item-mapper';
import { installLearningPack } from './pack-install';

/** Official payloads are immutable and independent of personal T21 snapshots. Index reads never decode lesson bodies. */
export function createRemoteItems(
  db: SqliteDatabase,
  fetchText: RemoteTransport,
  now: () => Date,
  freeBytes: () => Promise<number> = async () => Infinity,
  openPack?: LearningPackSource,
) {
  let generation = 0,
    suspended = 0;
  const jobs = new Map<
    string,
    { controller: AbortController; promise: Promise<void> }
  >();
  const listeners = new Set<() => void>();
  const invalidate = () => {
    generation++;
    jobs.forEach(job => job.controller.abort());
  };
  async function get(kind: RemoteItem['kind'], id: string, version?: number) {
    const { rows } = await db.execute(
      `SELECT * FROM remote_learning_items WHERE kind=? AND source_id=?${
        version === undefined ? '' : ' AND version=?'
      } ORDER BY version DESC LIMIT 1`,
      [kind, identity(id), ...(version === undefined ? [] : [version])],
    );
    const row = rows[0];
    if (!row) return null;
    try {
      if (
        typeof row.snapshot !== 'string' ||
        sha256Hex(encodeUtf8(row.snapshot)) !== row.snapshot_sha256
      )
        throw new Error('corrupt');
      const c: unknown = {
        schemaVersion: 1,
        catalogVersion: 'cached',
        lessons: kind === 'lesson' ? [JSON.parse(row.snapshot)] : [],
        decks: kind === 'deck' ? [JSON.parse(row.snapshot)] : [],
      };
      validateCatalog(c);
      const definition = kind === 'lesson' ? c.lessons[0] : c.decks[0];
      if (definition.id !== id || definition.version !== String(row.version))
        throw new Error('corrupt');
      return { definition, sha256: row.sha256 };
    } catch {
      await db.execute(
        'UPDATE remote_learning_items SET valid=0 WHERE kind=? AND source_id=? AND version=?',
        [kind, id, Number(row.version)],
      );
      return null;
    }
  }
  return {
    invalidate,
    suspend() {
      suspended++;
      invalidate();
      let done = false;
      return () => {
        if (!done) {
          done = true;
          suspended--;
        }
      };
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    cancel(item: RemoteItem) {
      jobs.get(`${item.kind}:${item.id}:${item.version}`)?.controller.abort();
      for (const [key, job] of jobs)
        if (key.startsWith('pack:')) job.controller.abort();
    },
    get,
    async reconcile() {
      if (jobs.size) return;
      await db.execute('DELETE FROM remote_pack_stage');
      const { rows } = await db.execute(
        'SELECT kind,source_id,version FROM remote_learning_items WHERE valid=1',
      );
      for (const row of rows) {
        if (
          (row.kind === 'lesson' || row.kind === 'deck') &&
          typeof row.source_id === 'string' &&
          typeof row.version === 'number'
        )
          await get(row.kind, row.source_id, row.version);
      }
      listeners.forEach(fn => fn());
    },
    async ready(item: RemoteItem) {
      const cached = await get(item.kind, item.id);
      return (
        !!cached &&
        (Number(cached.definition.version) > item.version ||
          (cached.definition.version === String(item.version) &&
            cached.sha256 === item.download.sha256))
      );
    },
    async registry(): Promise<RemoteItem[]> {
      const { rows } = await db.execute(
        'SELECT metadata FROM remote_learning_items WHERE valid=1 ORDER BY source_id,version',
      );
      return rows.flatMap(row => {
        try {
          return [parseStoredItem(row.metadata)];
        } catch {
          return [];
        }
      });
    },
    async remove(items: readonly RemoteItem[], scope: MaterialScope) {
      if (jobs.size) throw new Error('busy');
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        for (const item of items) {
          const references =
            item.kind === 'lesson'
              ? await tx.execute(
                  'SELECT 1 FROM catalog_material_links WHERE lesson_id=? AND version=? LIMIT 1',
                  [item.id, String(item.version)],
                )
              : await tx.execute(
                  'SELECT 1 FROM catalog_deck_links WHERE catalog_deck_id=? LIMIT 1',
                  [item.id],
                );
          if (!references.rows.length)
            await tx.execute(
              'DELETE FROM remote_learning_items WHERE kind=? AND source_id=? AND version=?',
              [item.kind, item.id, item.version],
            );
        }
      });
      listeners.forEach(fn => fn());
    },
    async removalPreview(items: readonly RemoteItem[], scope: MaterialScope) {
      const removable: RemoteItem[] = [];
      let bytes = 0;
      await db.transaction(async tx => {
        await assertLearningScope(tx, scope);
        for (const item of items) {
          const references =
            item.kind === 'lesson'
              ? await tx.execute(
                  'SELECT 1 FROM catalog_material_links WHERE lesson_id=? AND version=? LIMIT 1',
                  [item.id, String(item.version)],
                )
              : await tx.execute(
                  'SELECT 1 FROM catalog_deck_links WHERE catalog_deck_id=? LIMIT 1',
                  [item.id],
                );
          if (references.rows.length) continue;
          const result = await tx.execute(
            'SELECT length(CAST(snapshot AS BLOB)) AS bytes FROM remote_learning_items WHERE kind=? AND source_id=? AND version=?',
            [item.kind, item.id, item.version],
          );
          if (typeof result.rows[0]?.bytes === 'number') {
            removable.push(item);
            bytes += result.rows[0].bytes;
          }
        }
      });
      return { items: removable, bytes };
    },
    ...(openPack
      ? {
          pack: async (
            manifest: UpdateManifest,
            transfer: Extract<DownloadTransfer, { kind: 'pack' }>,
            scope: MaterialScope,
            progress: (bytes: number) => void,
            phase?: (value: 'downloading' | 'verifying' | 'installing') => void,
          ) => {
            const key = 'pack:' + transfer.pack.id;
            if (suspended || jobs.has(key)) throw new Error('busy');
            const controller = new AbortController(),
              token = generation,
              jobId = `pack_${now().getTime()}_${Math.random()
                .toString(36)
                .slice(2)}`;
            const valid = () =>
              !controller.signal.aborted && token === generation && !suspended;
            const promise = (async () => {
              await installLearningPack({
                db,
                openPack,
                manifest,
                transfer,
                scope,
                progress,
                controller,
                valid,
                jobId,
                now,
                changed: () => listeners.forEach(fn => fn()),
                phase,
              });
            })().finally(() => jobs.delete(key));
            jobs.set(key, { controller, promise });
            return promise;
          },
        }
      : {}),
    download(
      manifest: UpdateManifest,
      item: RemoteItem,
      scope: MaterialScope,
      progress: (bytes: number) => void,
      phase?: (value: 'downloading' | 'verifying' | 'installing') => void,
    ): Promise<void> {
      if (suspended) return Promise.reject(new Error('canceled'));
      const key = `${item.kind}:${item.id}:${item.version}`;
      const existing = jobs.get(key);
      if (existing) return existing.promise;
      const controller = new AbortController(),
        token = generation;
      const valid = () =>
        !controller.signal.aborted && token === generation && !suspended;
      const promise = (async () => {
        const cached = await get(item.kind, item.id);
        if (!valid()) throw new Error('canceled');
        if (cached && Number(cached.definition.version) > item.version) return;
        if (cached && cached.definition.version === String(item.version)) {
          if (cached.sha256 !== item.download.sha256)
            throw new Error('immutableVersionChanged');
          return;
        }
        if ((await freeBytes()) < item.download.byteLength * 4 + 1024 * 1024)
          throw new Error('noSpace');
        const raw = await fetchText(
          itemUrl(manifest, item),
          item.download.byteLength,
          controller.signal,
          progress,
        );
        if (!valid()) throw new Error('canceled');
        phase?.('verifying');
        const definition = mapRemoteItem(
          raw,
          item,
          itemUrl(manifest, item),
          now().toISOString(),
        );
        phase?.('installing');
        await commitOfficialItem(
          db,
          item,
          JSON.stringify(definition),
          scope,
          valid,
        );
        listeners.forEach(fn => fn());
      })().finally(() => {
        jobs.delete(key);
      });
      jobs.set(key, { controller, promise });
      return promise;
    },
  };
}
