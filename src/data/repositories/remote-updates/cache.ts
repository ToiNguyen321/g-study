import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import {
  parseManifest,
  parseRemoteCatalog,
  canonicalJson,
} from '@/domain/remote-updates/contract';
import {
  buildNotices,
  decodeNotice,
  diffCatalog,
} from '@/domain/remote-updates/notices';
import type {
  UpdateCache,
  UpdateRepository,
} from '@/domain/remote-updates/checker';
import type { UpdateNotice } from '@/domain/remote-updates/notices';

/** Cache pointer and revision CAS share a transaction; no personal profile data is read or mutated. */
export function createUpdateRepository(db: SqliteDatabase): UpdateRepository {
  return {
    async readAppPolicy() {
      const { rows } = await db.execute(
        'SELECT manifest_raw FROM remote_app_update_policy WHERE singleton=1',
      );
      const raw = rows[0]?.manifest_raw;
      if (raw === undefined) return null;
      if (typeof raw !== 'string') throw new Error('invalidAppPolicy');
      return raw;
    },
    async commitAppPolicy(raw, valid) {
      const next = parseManifest(raw);
      await db.transaction(async tx => {
        if (!valid()) throw new Error('canceled');
        const { rows } = await tx.execute(
          'SELECT manifest_raw FROM remote_app_update_policy WHERE singleton=1',
        );
        const previousRaw = rows[0]?.manifest_raw;
        if (typeof previousRaw === 'string') {
          const previous = parseManifest(previousRaw);
          if (
            next.revision < previous.revision ||
            (next.revision === previous.revision &&
              canonicalJson(raw) !== canonicalJson(previousRaw))
          )
            throw new Error('revisionConflict');
        }
        await tx.execute(
          'INSERT INTO remote_app_update_policy(singleton,manifest_raw) VALUES(1,?) ON CONFLICT(singleton) DO UPDATE SET manifest_raw=excluded.manifest_raw',
          [raw],
        );
        if (!valid()) throw new Error('canceled');
      });
    },
    async read() {
      const { rows } = await db.execute(
        'SELECT * FROM remote_update_cache WHERE singleton=1',
      );
      const r = rows[0];
      const cache: UpdateCache | null =
        r &&
        typeof r.manifest_raw === 'string' &&
        typeof r.catalog_raw === 'string' &&
        typeof r.last_success === 'string'
          ? {
              manifestRaw: r.manifest_raw,
              catalogRaw: r.catalog_raw,
              lastSuccess: r.last_success,
            }
          : null;
      // Legacy auto_check is deliberately ignored: checking is now an app responsibility.
      return { cache };
    },
    async commit(cache, previousRevision, valid) {
      await db.transaction(async tx => {
        if (!valid()) throw new Error('canceled');
        const current = await tx.execute(
          'SELECT manifest_raw,catalog_raw FROM remote_update_cache WHERE singleton=1',
        );
        const raw = current.rows[0]?.manifest_raw;
        const oldRaw = current.rows[0]?.catalog_raw;
        let revision: number | null = null;
        let oldCatalog = null;
        try {
          if (typeof raw === 'string' && typeof oldRaw === 'string') {
            const previous = parseManifest(raw);
            oldCatalog = parseRemoteCatalog(oldRaw, previous);
            revision = previous.revision;
          }
        } catch {
          /* Corrupt reconstructible cache can be replaced. */
        }
        if (revision !== previousRevision) throw new Error('conflict');
        const manifest = parseManifest(cache.manifestRaw);
        const catalog = parseRemoteCatalog(cache.catalogRaw, manifest);
        const notices = buildNotices(
          manifest,
          diffCatalog(oldCatalog, catalog),
          cache.lastSuccess,
        );
        for (const notice of notices) {
          await tx.execute(
            'INSERT INTO remote_update_notices(id,payload) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload',
            [notice.id, JSON.stringify(notice)],
          );
        }
        await tx.execute(
          'INSERT INTO remote_update_cache(singleton,manifest_raw,catalog_raw,last_success) VALUES(1,?,?,?) ON CONFLICT(singleton) DO UPDATE SET manifest_raw=excluded.manifest_raw,catalog_raw=excluded.catalog_raw,last_success=excluded.last_success',
          [cache.manifestRaw, cache.catalogRaw, cache.lastSuccess],
        );
        if (!valid()) throw new Error('canceled');
      });
    },
  };
}

export function createNoticeRepository(
  db: SqliteDatabase,
  now: () => Date,
  changed: () => void = () => {},
) {
  return {
    /** Claim before presenting: a crash may skip a toast, but never repeats it. Inbox/read state is preserved. The validity fence rolls back background/unmounted claims. */
    async claimPresentation(
      appNotice: UpdateNotice | null,
      valid: () => boolean,
      scope: 'all' | 'app' | 'content' = 'all',
    ): Promise<UpdateNotice[]> {
      let claimed: UpdateNotice[] = [];
      await db.transaction(async tx => {
        if (!valid()) throw new Error('canceled');
        if (appNotice) {
          await tx.execute(
            'INSERT INTO remote_update_notices(id,payload) VALUES(?,?) ON CONFLICT(id) DO NOTHING',
            [appNotice.id, JSON.stringify(appNotice)],
          );
        }
        // App popup and DEV content toast claim independently; neither may consume the other's presentation.
        const filter =
          scope === 'app'
            ? ' AND id=?'
            : scope === 'content'
            ? " AND id NOT LIKE 'app:%'"
            : '';
        const { rows } = await tx.execute(
          `SELECT * FROM remote_update_notices WHERE presented_at IS NULL AND read_at IS NULL AND dismissed_at IS NULL${filter} ORDER BY json_extract(payload,'$.publishedAt') DESC,id DESC LIMIT 1000`,
          scope === 'app' ? [appNotice?.id ?? ''] : [],
        );
        const items = rows.map(row => {
          if (typeof row.payload !== 'string') throw new Error('invalid');
          return decodeNotice(row.payload, false, false);
        });
        const at = now().toISOString();
        for (const item of items) {
          await tx.execute(
            'UPDATE remote_update_notices SET presented_at=? WHERE id=?',
            [at, item.id],
          );
        }
        if (!valid()) throw new Error('canceled');
        claimed = items;
      });
      return claimed;
    },
    async list() {
      const { rows } = await db.execute(
        "SELECT * FROM remote_update_notices WHERE dismissed_at IS NULL ORDER BY json_extract(payload,'$.publishedAt') DESC,id DESC LIMIT 1000",
      );
      return rows.map(row => {
        if (typeof row.payload !== 'string') throw new Error('invalid');
        return decodeNotice(
          row.payload,
          row.read_at !== null,
          row.dismissed_at !== null,
        );
      });
    },
    async read(id?: string) {
      await db.execute(
        `UPDATE remote_update_notices SET read_at=COALESCE(read_at,?)${
          id ? ' WHERE id=?' : ''
        }`,
        id ? [now().toISOString(), id] : [now().toISOString()],
      );
      changed();
    },
    async dismiss(id: string) {
      await db.execute(
        'UPDATE remote_update_notices SET dismissed_at=? WHERE id=?',
        [now().toISOString(), id],
      );
      changed();
    },
  };
}
