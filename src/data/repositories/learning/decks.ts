import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import type { ImportApproval } from '@/domain/use-cases/vocabulary/import-conflicts';
import { importVocabulary } from '@/data/repositories/vocabulary/import-vocabulary';
import { assertLearningScope } from './placement';

/** T21 retains one Deck identity across catalog updates; F03/T17 still own every word, sense, card and membership. */
export async function importCatalogDeck(
  db: SqliteDatabase,
  scope: MaterialScope,
  language: string,
  items: ImportItem[],
  now: () => Date,
  catalogDeckId: string,
  name: string,
  actionId: string,
  restoreArchived: boolean,
  approval?: ImportApproval,
) {
  let outcome: Awaited<ReturnType<typeof importVocabulary>> | undefined;
  try {
    await db.transaction(async tx => {
      await assertLearningScope(tx, scope);
      const { rows } = await tx.execute(
        'SELECT l.deck_id,d.archived,d.deleted_at FROM catalog_deck_links l JOIN vocabulary_decks d ON d.owner_id=l.owner_id AND d.language_profile_id=l.language_profile_id AND d.id=l.deck_id WHERE l.owner_id=? AND l.language_profile_id=? AND l.catalog_deck_id=?',
        [scope.ownerId, scope.languageProfileId, catalogDeckId],
      );
      const link = rows[0];
      if (
        link &&
        (link.archived !== 0 ||
          link.deleted_at !== null ||
          typeof link.deck_id !== 'string')
      )
        throw new Error('unavailable');
      const existingId =
        typeof link?.deck_id === 'string' ? link.deck_id : undefined;
      const adapter: SqliteDatabase = {
        execute: (sql, p) => tx.execute(sql, p),
        transaction: work => work(tx),
      };
      outcome = await importVocabulary(
        adapter,
        scope,
        language,
        items,
        now,
        existingId ? undefined : name,
        existingId,
        actionId,
        restoreArchived,
        approval,
      );
      if (outcome.kind === 'left') throw new Error('importFailed');
      if (!outcome.value.deckId) throw new Error('missingDeck');
      if (!link)
        await tx.execute(
          'INSERT INTO catalog_deck_links(owner_id,language_profile_id,catalog_deck_id,deck_id) VALUES(?,?,?,?)',
          [
            scope.ownerId,
            scope.languageProfileId,
            catalogDeckId,
            outcome.value.deckId,
          ],
        );
    });
    if (!outcome) throw new Error('storage');
    return outcome;
  } catch (cause) {
    return outcome?.kind === 'left'
      ? outcome
      : { kind: 'left' as const, error: { code: 'storage' as const, cause } };
  }
}

/** Reads the existing personal copy without materializing, reimporting or restoring catalog content. */
export async function readCatalogDeckCopies(
  db: SqliteDatabase,
  scope: MaterialScope,
) {
  const { rows } = await db.execute(
    `SELECT link.catalog_deck_id, deck.id, deck.name, deck.archived, deck.deleted_at
     FROM catalog_deck_links link JOIN vocabulary_decks deck ON deck.owner_id=link.owner_id AND deck.language_profile_id=link.language_profile_id AND deck.id=link.deck_id
     WHERE link.owner_id=? AND link.language_profile_id=?`,
    [scope.ownerId, scope.languageProfileId],
  );
  return rows.map(row => {
    if (
      typeof row.catalog_deck_id !== 'string' ||
      typeof row.id !== 'string' ||
      typeof row.name !== 'string' ||
      typeof row.archived !== 'number'
    )
      throw new Error('Invalid personal deck link.');
    return {
      catalogDeckId: row.catalog_deck_id,
      deckId: row.id,
      name: row.name,
      unavailable: row.archived !== 0 || row.deleted_at !== null,
    };
  });
}
