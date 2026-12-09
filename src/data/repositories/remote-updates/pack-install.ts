import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { LearningPackSource } from '@/domain/remote-updates/pack';
import type { UpdateManifest } from '@/domain/remote-updates/contract';
import type { DownloadTransfer } from '@/domain/remote-updates/planner';
import { itemUrl } from '@/domain/remote-updates/contract';
import { contentKey } from '@/domain/remote-updates/catalog';
import { commitOfficialItem } from './item-commit';
import { mapRemoteItem } from './item-mapper';

/** Verify every member into bounded SQLite staging before any live cache mutation; then commit each item independently. */
export async function installLearningPack({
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
  changed,
  phase,
}: {
  db: SqliteDatabase;
  openPack: LearningPackSource;
  manifest: UpdateManifest;
  transfer: Extract<DownloadTransfer, { kind: 'pack' }>;
  scope: MaterialScope;
  progress: (bytes: number) => void;
  controller: AbortController;
  valid: () => boolean;
  jobId: string;
  now: () => Date;
  changed: () => void;
  phase?: (value: 'downloading' | 'verifying' | 'installing') => void;
}) {
  const stage = await openPack(transfer.pack, controller.signal, bytes => {
    progress(bytes);
    if (bytes === transfer.pack.byteLength) phase?.('verifying');
  });
  try {
    const expected = new Map(transfer.members.map(i => [contentKey(i), i])),
      seen = new Set<string>();
    for await (const record of stage.records) {
      if (!valid()) throw new Error('canceled');
      const recordKey = contentKey(record),
        item = expected.get(recordKey);
      if (!item || item.version !== record.version || seen.has(recordKey))
        throw new Error('invalidMembership');
      seen.add(recordKey);
      const installed = await db.execute(
        'SELECT sha256 FROM remote_learning_items WHERE kind=? AND source_id=? AND version=?',
        [item.kind, item.id, item.version],
      );
      if (
        installed.rows[0] &&
        installed.rows[0].sha256 !== item.download.sha256
      )
        throw new Error('immutableVersionChanged');
      const definition = mapRemoteItem(
        record.raw,
        item,
        itemUrl(manifest, item),
        now().toISOString(),
      );
      await db.execute(
        'INSERT INTO remote_pack_stage(job_id,item_key,snapshot) VALUES(?,?,?)',
        [jobId, recordKey, JSON.stringify(definition)],
      );
    }
    if (seen.size !== expected.size || seen.size !== transfer.pack.itemCount)
      throw new Error('invalidMembership');
    // No official item changes until every member, including the last, passed hash/schema/membership checks.
    phase?.('installing');
    for (const item of transfer.missing) {
      if (!valid()) throw new Error('canceled');
      const { rows } = await db.execute(
        'SELECT snapshot FROM remote_pack_stage WHERE job_id=? AND item_key=?',
        [jobId, contentKey(item)],
      );
      if (typeof rows[0]?.snapshot !== 'string')
        throw new Error('invalidStage');
      await commitOfficialItem(db, item, rows[0].snapshot, scope, valid);
      changed();
    }
  } finally {
    await db.execute('DELETE FROM remote_pack_stage WHERE job_id=?', [jobId]);
    await stage.close();
  }
}
