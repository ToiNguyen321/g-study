import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';

/** Inserts the actual v5–v12 vocabulary shape. Current repositories require
 * newer columns and cannot be used to manufacture a historical migration input.
 */
export async function seedLegacyVocabulary(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  word: string,
  meaning: string,
) {
  const stamp = now().toISOString();
  let id = '';
  await database.transaction(async tx => {
    const {
      rows: [saved],
    } = await tx.execute(
      `INSERT INTO vocabulary (owner_id,created_at,updated_at,language_profile_id,surface_form,normalized_form,type)
      VALUES (?,?,?,?,?,?,'word') RETURNING id`,
      [
        scope.ownerId,
        stamp,
        stamp,
        scope.languageProfileId,
        word,
        word.toLowerCase(),
      ],
    );
    if (typeof saved?.id !== 'string') throw new Error('Missing legacy word');
    id = saved.id;
    const {
      rows: [sense],
    } = await tx.execute(
      `INSERT INTO vocabulary_senses (owner_id,created_at,updated_at,vocabulary_id,explanation_language,meaning,normalized_meaning)
      VALUES (?,?,?,?,'vi',?,?) RETURNING id`,
      [scope.ownerId, stamp, stamp, id, meaning, meaning.toLowerCase()],
    );
    if (typeof sense?.id !== 'string') throw new Error('Missing legacy sense');
    await tx.execute(
      `INSERT INTO review_cards (owner_id,created_at,updated_at,vocabulary_id,sense_id,direction,due_at)
      VALUES (?,?,?,?,?,'targetToExplanation',?)`,
      [scope.ownerId, stamp, stamp, id, sense.id, stamp],
    );
  });
  return id;
}
