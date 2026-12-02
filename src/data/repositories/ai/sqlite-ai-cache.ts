import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { aiFailure } from '@/domain/entities/ai/ai';
import type { AiCache } from '@/domain/services/ai/ports';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';

export function createSqliteAiCache(
  database: SqliteDatabase,
  ownerId: string,
  maxPayloadBytes: number,
  now: () => Date,
): AiCache {
  return {
    async get(task, key, schemaVersion) {
      try {
        const {
          rows: [row],
        } = await database.execute(
          `SELECT payload FROM ai_cache
            WHERE owner_id = ? AND task = ? AND cache_key = ? AND schema_version = ?
              AND length(CAST(payload AS BLOB)) <= ?`,
          [ownerId, task, key, schemaVersion, maxPayloadBytes],
        );
        if (typeof row?.payload !== 'string') {
          return { kind: 'right', value: null };
        }
        const value: unknown = JSON.parse(row.payload);
        return { kind: 'right', value };
      } catch {
        return aiFailure('storage');
      }
    },
    async put(task, key, schemaVersion, payload) {
      try {
        const serialized = JSON.stringify(payload);
        if (!serialized || utf8Bytes(serialized) > maxPayloadBytes) {
          return aiFailure('payloadTooLarge');
        }
        await database.execute(
          `INSERT INTO ai_cache (owner_id, task, cache_key, schema_version, payload, created_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (owner_id, task, cache_key) DO UPDATE SET
            schema_version = excluded.schema_version, payload = excluded.payload,
            created_at = excluded.created_at`,
          [ownerId, task, key, schemaVersion, serialized, now().toISOString()],
        );
        return { kind: 'right', value: undefined };
      } catch {
        return aiFailure('storage');
      }
    },
  };
}
