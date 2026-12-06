import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { IdentityRepository } from '@/domain/repositories/identity-repository';
import { localIdentityEvidence } from '@/domain/entities/access/local-identity';

/** Reads the live owner after startup/restore; no memoized owner can leak across a restored workspace.
 * Existing local_profiles.created_at already persists first local evidence, so no placeholder migration is needed.
 */
export function createSqliteIdentityRepository(
  database: SqliteDatabase,
): IdentityRepository {
  return {
    async read() {
      try {
        const { rows } = await database.execute(
          'SELECT id, created_at FROM local_profiles WHERE singleton = 1',
        );
        const owner = rows[0];
        if (!owner || typeof owner.id !== 'string')
          throw new Error('Local owner is unavailable.');
        return {
          kind: 'right',
          value: localIdentityEvidence({
            id: owner.id,
            createdAt: owner.created_at,
          }),
        };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
  };
}
