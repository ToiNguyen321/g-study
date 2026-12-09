import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { assertLearningScope } from '@/data/repositories/learning/placement';
import type { RemoteItem } from '@/domain/remote-updates/contract';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

/** Only official cache is mutated. Personal Materials/senses/cards and their offsets remain with F01/T17. */
export async function commitOfficialItem(
  db: SqliteDatabase,
  item: RemoteItem,
  snapshot: string,
  scope: MaterialScope,
  valid: () => boolean,
) {
  const snapshotHash = sha256Hex(encodeUtf8(snapshot));
  await db.transaction(async tx => {
    if (!valid()) throw new Error('canceled');
    await assertLearningScope(tx, scope);
    const { rows } = await tx.execute(
      'SELECT version,sha256 FROM remote_learning_items WHERE kind=? AND source_id=? ORDER BY version DESC LIMIT 1',
      [item.kind, item.id],
    );
    const old = rows[0];
    if (old && Number(old.version) > item.version) return;
    if (
      old &&
      old.version === item.version &&
      old.sha256 !== item.download.sha256
    )
      throw new Error('immutableVersionChanged');
    await tx.execute(
      'INSERT INTO remote_learning_items(kind,source_id,version,sha256,metadata,snapshot,snapshot_sha256,valid) VALUES(?,?,?,?,?,?,?,1) ON CONFLICT(kind,source_id,version) DO UPDATE SET metadata=excluded.metadata,snapshot=excluded.snapshot,snapshot_sha256=excluded.snapshot_sha256,valid=1',
      [
        item.kind,
        item.id,
        item.version,
        item.download.sha256,
        JSON.stringify(item),
        snapshot,
        snapshotHash,
      ],
    );
  });
}
