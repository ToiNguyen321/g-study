import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import type { MaterialScope } from '@/domain/entities/material/material';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';

/** Every operation keeps membership within the active owner and language profile. */
export function createDeckRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
) {
  return {
    async availableSenses(deckId: string, query: string) {
      try {
        const normalized = englishLanguageProcessor.normalize(query);
        const { rows } = await database.execute(
          `SELECT sense.id, word.surface_form, sense.meaning,
          EXISTS (SELECT 1 FROM vocabulary_deck_items item WHERE item.owner_id = word.owner_id AND item.deck_id = ? AND item.sense_id = sense.id AND item.deleted_at IS NULL) AS linked
          FROM vocabulary word JOIN vocabulary_senses sense ON sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.deleted_at IS NULL
          WHERE word.owner_id = ? AND word.language_profile_id = ? AND word.deleted_at IS NULL AND word.archived = 0
          AND (? = '' OR instr(word.normalized_form, ?) > 0 OR instr(sense.normalized_meaning, ?) > 0)
          ORDER BY word.normalized_form, sense.normalized_meaning, sense.id LIMIT 100`,
          [
            deckId,
            scope.ownerId,
            scope.languageProfileId,
            normalized,
            normalized,
            normalized,
          ],
        );
        return {
          kind: 'right' as const,
          value: rows.map(row => {
            if (
              typeof row.id !== 'string' ||
              typeof row.surface_form !== 'string' ||
              typeof row.meaning !== 'string' ||
              typeof row.linked !== 'number'
            )
              throw new Error('Invalid sense.');
            return {
              id: row.id,
              term: row.surface_form,
              meaning: row.meaning,
              linked: row.linked === 1,
            };
          }),
        };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async addSense(deckId: string, senseId: string) {
      try {
        const timestamp = now().toISOString();
        const result = await database.execute(
          `INSERT OR IGNORE INTO vocabulary_deck_items (owner_id, deck_id, sense_id, created_at, updated_at)
          SELECT deck.owner_id, deck.id, sense.id, ?, ? FROM vocabulary_decks deck
          JOIN vocabulary word ON word.owner_id = deck.owner_id AND word.language_profile_id = deck.language_profile_id AND word.deleted_at IS NULL AND word.archived = 0
          JOIN vocabulary_senses sense ON sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.deleted_at IS NULL
          WHERE deck.owner_id = ? AND deck.language_profile_id = ? AND deck.id = ? AND deck.deleted_at IS NULL AND deck.archived = 0 AND sense.id = ? RETURNING id`,
          [
            timestamp,
            timestamp,
            scope.ownerId,
            scope.languageProfileId,
            deckId,
            senseId,
          ],
        );
        if (!result.rows.length) {
          const existing = await database.execute(
            'SELECT item.id FROM vocabulary_deck_items item JOIN vocabulary_decks deck ON deck.owner_id = item.owner_id AND deck.id = item.deck_id WHERE item.owner_id = ? AND deck.language_profile_id = ? AND deck.id = ? AND deck.archived = 0 AND deck.deleted_at IS NULL AND item.sense_id = ? AND item.deleted_at IS NULL',
            [scope.ownerId, scope.languageProfileId, deckId, senseId],
          );
          if (!existing.rows.length)
            throw new Error('Sense or deck is unavailable.');
        }
        return { kind: 'right' as const, value: undefined };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async get(deckId: string) {
      try {
        const {
          rows: [row],
        } = await database.execute(
          'SELECT id, name, revision, archived FROM vocabulary_decks WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND deleted_at IS NULL',
          [scope.ownerId, scope.languageProfileId, deckId],
        );
        if (!row) return { kind: 'right' as const, value: null };
        if (
          typeof row.id !== 'string' ||
          typeof row.name !== 'string' ||
          typeof row.revision !== 'number'
        )
          throw new Error('Invalid deck.');
        return {
          kind: 'right' as const,
          value: {
            id: row.id,
            name: row.name,
            revision: row.revision,
            archived: row.archived === 1,
          },
        };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async items(deckId: string) {
      try {
        const { rows } = await database.execute(
          `SELECT item.id, word.id AS vocabulary_id, word.surface_form, sense.meaning FROM vocabulary_deck_items item JOIN vocabulary_decks deck ON deck.owner_id = item.owner_id AND deck.id = item.deck_id JOIN vocabulary_senses sense ON sense.owner_id = item.owner_id AND sense.id = item.sense_id JOIN vocabulary word ON word.owner_id = sense.owner_id AND word.id = sense.vocabulary_id WHERE deck.owner_id = ? AND deck.language_profile_id = ? AND deck.id = ? AND deck.deleted_at IS NULL AND item.deleted_at IS NULL AND sense.deleted_at IS NULL AND word.deleted_at IS NULL ORDER BY word.normalized_form, sense.normalized_meaning`,
          [scope.ownerId, scope.languageProfileId, deckId],
        );
        return {
          kind: 'right' as const,
          value: rows.map(row => {
            if (
              typeof row.id !== 'string' ||
              typeof row.vocabulary_id !== 'string' ||
              typeof row.surface_form !== 'string' ||
              typeof row.meaning !== 'string'
            )
              throw new Error('Invalid deck item.');
            return {
              id: row.id,
              vocabularyId: row.vocabulary_id,
              term: row.surface_form,
              meaning: row.meaning,
            };
          }),
        };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async removeItem(deckId: string, itemId: string) {
      try {
        const { rows } = await database.execute(
          `UPDATE vocabulary_deck_items SET deleted_at = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND deck_id = ? AND id = ? AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM vocabulary_decks deck WHERE deck.owner_id = vocabulary_deck_items.owner_id AND deck.id = vocabulary_deck_items.deck_id AND deck.language_profile_id = ? AND deck.archived = 0 AND deck.deleted_at IS NULL) RETURNING id`,
          [
            now().toISOString(),
            now().toISOString(),
            scope.ownerId,
            deckId,
            itemId,
            scope.languageProfileId,
          ],
        );
        if (rows.length !== 1) throw new Error('Deck item changed.');
        return { kind: 'right' as const, value: undefined };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async list(archived: boolean) {
      try {
        const { rows } = await database.execute(
          `SELECT deck.id, deck.name, deck.revision, count(DISTINCT item.sense_id) AS total, count(DISTINCT card.vocabulary_id) AS words, count(DISTINCT CASE WHEN card.due_at <= ? AND card.last_reviewed_at IS NOT NULL AND card.direction = 'targetToExplanation' THEN card.id END) AS due FROM vocabulary_decks deck LEFT JOIN vocabulary_deck_items item ON item.owner_id = deck.owner_id AND item.deck_id = deck.id AND item.deleted_at IS NULL LEFT JOIN active_review_cards card ON card.owner_id = item.owner_id AND card.sense_id = item.sense_id AND card.language_profile_id = deck.language_profile_id WHERE deck.owner_id = ? AND deck.language_profile_id = ? AND deck.archived = ? AND deck.deleted_at IS NULL GROUP BY deck.id ORDER BY deck.name`,
          [
            now().toISOString(),
            scope.ownerId,
            scope.languageProfileId,
            Number(archived),
          ],
        );
        return {
          kind: 'right' as const,
          value: rows.map(row => {
            if (
              typeof row.id !== 'string' ||
              typeof row.name !== 'string' ||
              typeof row.revision !== 'number' ||
              typeof row.total !== 'number' ||
              typeof row.words !== 'number' ||
              typeof row.due !== 'number'
            )
              throw new Error('Invalid deck.');
            return {
              id: row.id,
              name: row.name,
              revision: row.revision,
              total: row.total,
              words: row.words,
              due: row.due,
            };
          }),
        };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async rename(id: string, revision: number, name: string) {
      try {
        const trimmed = name.trim();
        if (!trimmed || trimmed.length > 120) throw new Error('Invalid name.');
        const { rows } = await database.execute(
          'UPDATE vocabulary_decks SET name = ?, normalized_name = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL RETURNING id',
          [
            trimmed,
            englishLanguageProcessor.normalize(trimmed),
            now().toISOString(),
            scope.ownerId,
            scope.languageProfileId,
            id,
            revision,
          ],
        );
        if (rows.length !== 1) throw new Error('Deck changed.');
        return { kind: 'right' as const, value: undefined };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
    async setArchived(id: string, revision: number, archived: boolean) {
      try {
        const { rows } = await database.execute(
          'UPDATE vocabulary_decks SET archived = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL RETURNING id',
          [
            Number(archived),
            now().toISOString(),
            scope.ownerId,
            scope.languageProfileId,
            id,
            revision,
          ],
        );
        if (rows.length !== 1) throw new Error('Deck changed.');
        return { kind: 'right' as const, value: undefined };
      } catch (cause) {
        return {
          kind: 'left' as const,
          error: { code: 'storage' as const, cause },
        };
      }
    },
  };
}
