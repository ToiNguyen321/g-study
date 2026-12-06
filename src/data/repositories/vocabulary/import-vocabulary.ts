import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { createSqliteVocabularyRepository } from '@/data/repositories/vocabulary/sqlite-vocabulary-repository';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { VocabularyType } from '@/domain/entities/vocabulary/vocabulary';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import {
  importConflicts,
  importSnapshot,
} from '@/domain/use-cases/vocabulary/import-conflicts';
import type {
  ImportApproval,
  ImportMatch,
} from '@/domain/use-cases/vocabulary/import-conflicts';
import {
  importItemType,
  validateImportDraft,
} from '@/domain/use-cases/vocabulary/import-parser';
import { createVocabulary } from '@/domain/use-cases/vocabulary/vocabulary';

class ImportPreviewChanged extends Error {}

/** Bounded preflight finds existing words in batches; the commit rechecks the same scope. */
export async function inspectVocabularyImport(
  database: SqliteDatabase,
  scope: MaterialScope,
  explanationLanguage: string,
  items: readonly ImportItem[],
) {
  const keys = [
    ...new Set(
      items
        .map(item => englishLanguageProcessor.normalize(item.term))
        .filter(Boolean),
    ),
  ];
  const matches = new Map<string, ImportMatch>();
  for (let start = 0; start < keys.length; start += 100) {
    const chunk = keys.slice(start, start + 100);
    const { rows } = await database.execute(
      `SELECT word.id, word.revision, word.normalized_form, word.type, word.archived, sense.id AS sense_id, sense.revision AS sense_revision, sense.normalized_meaning FROM vocabulary word LEFT JOIN vocabulary_senses sense ON sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.explanation_language = ? AND sense.deleted_at IS NULL WHERE word.owner_id = ? AND word.language_profile_id = ? AND word.deleted_at IS NULL AND word.normalized_form IN (${chunk
        .map(() => '?')
        .join(',')})`,
      [explanationLanguage, scope.ownerId, scope.languageProfileId, ...chunk],
    );
    for (const row of rows) {
      if (
        typeof row.id !== 'string' ||
        typeof row.revision !== 'number' ||
        typeof row.normalized_form !== 'string' ||
        typeof row.type !== 'string' ||
        typeof row.archived !== 'number'
      )
        throw new Error('Invalid word.');
      const identity = JSON.stringify([row.normalized_form, row.type]);
      let match = matches.get(identity);
      if (!match) {
        match = {
          id: row.id,
          revision: row.revision,
          normalized: row.normalized_form,
          type: row.type,
          archived: row.archived === 1,
          meanings: [],
          senseRevisions: [],
        };
        matches.set(identity, match);
      }
      if (typeof row.normalized_meaning === 'string') {
        if (
          typeof row.sense_id !== 'string' ||
          typeof row.sense_revision !== 'number'
        )
          throw new Error('Invalid sense.');
        match.meanings.push(row.normalized_meaning);
        match.senseRevisions.push(`${row.sense_id}:${row.sense_revision}`);
      }
    }
  }
  return [...matches.values()];
}

/** Commits selected vocabulary using the same F03 rules and a single SQLite transaction. */
export async function importVocabulary(
  database: SqliteDatabase,
  scope: MaterialScope,
  explanationLanguage: string,
  items: ImportItem[],
  now: () => Date,
  deckName?: string,
  existingDeckId?: string,
  actionId?: string,
  restoreArchived = false,
  approval?: ImportApproval,
) {
  try {
    let count = 0;
    let details = {
      words: 0,
      senses: 0,
      cards: 0,
      memberships: 0,
      skipped: 0,
      missing: 0,
    };
    let deckId: string | undefined;
    await database.transaction(async tx => {
      if (actionId) {
        const receipt = await tx.execute(
          'SELECT result_count, result_details, deck_id FROM vocabulary_import_receipts WHERE owner_id = ? AND language_profile_id = ? AND action_id = ?',
          [scope.ownerId, scope.languageProfileId, actionId],
        );
        if (receipt.rows[0]) {
          if (typeof receipt.rows[0].result_count !== 'number')
            throw new Error('Invalid import receipt.');
          count = receipt.rows[0].result_count;
          if (typeof receipt.rows[0].result_details !== 'string')
            throw new Error('Invalid import receipt.');
          details = JSON.parse(receipt.rows[0].result_details);
          deckId =
            typeof receipt.rows[0].deck_id === 'string'
              ? receipt.rows[0].deck_id
              : undefined;
          return;
        }
      }
      const profile = await tx.execute(
        'SELECT target_language, explanation_language FROM language_profiles WHERE owner_id = ? AND id = ? AND deleted_at IS NULL',
        [scope.ownerId, scope.languageProfileId],
      );
      if (
        profile.rows[0]?.target_language !== 'en' ||
        explanationLanguage !== 'vi' ||
        profile.rows[0]?.explanation_language !== explanationLanguage
      )
        throw new Error('Unsupported profile.');
      if (existingDeckId) {
        const deck = await tx.execute(
          'SELECT id FROM vocabulary_decks WHERE owner_id = ? AND language_profile_id = ? AND id = ? AND archived = 0 AND deleted_at IS NULL',
          [scope.ownerId, scope.languageProfileId, existingDeckId],
        );
        if (!deck.rows.length) throw new Error('Deck is unavailable.');
        deckId = existingDeckId;
      } else if (deckName !== undefined) {
        const name = deckName.trim();
        if (!name || name.length > 120) throw new Error('Invalid deck name.');
        const rows = await tx.execute(
          'INSERT INTO vocabulary_decks (owner_id, language_profile_id, name, normalized_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
          [
            scope.ownerId,
            scope.languageProfileId,
            name,
            englishLanguageProcessor.normalize(name),
            now().toISOString(),
            now().toISOString(),
          ],
        );
        if (typeof rows.rows[0]?.id !== 'string')
          throw new Error('Deck was not created.');
        deckId = rows.rows[0].id;
      }
      const adapter: SqliteDatabase = {
        execute: (sql, params) => tx.execute(sql, params),
        transaction: work => work(tx),
      };
      const vocabulary = createVocabulary(
        createSqliteVocabularyRepository(
          adapter,
          scope,
          explanationLanguage,
          now,
        ),
        englishLanguageProcessor,
      );
      validateImportDraft(items);
      items = items.map(item => ({
        ...item,
        term: item.term.trim(),
        meaning: item.meaning.trim(),
      }));
      const inspected = await inspectVocabularyImport(
        adapter,
        scope,
        explanationLanguage,
        items,
      );
      if (
        approval &&
        importSnapshot(inspected) !== importSnapshot(approval.matches)
      )
        throw new ImportPreviewChanged('Import preview changed.');
      const conflicts = importConflicts(items, inspected);
      if (
        (conflicts.newMeanings && !approval?.allowNewMeanings) ||
        (conflicts.missingMeanings && !approval?.allowMissingMeanings)
      )
        throw new Error('Import requires confirmation.');
      const known = new Map(
        inspected.map(item => [
          JSON.stringify([item.normalized, item.type]),
          item,
        ]),
      );
      const memberships: {
        term: string;
        type: VocabularyType;
        meaning: string;
      }[] = [];
      const seen = new Set<string>();
      for (const item of items) {
        const type = importItemType(item);
        const key = JSON.stringify([
          englishLanguageProcessor.normalize(item.term),
          type,
          englishLanguageProcessor.normalize(item.meaning),
        ]);
        if (seen.has(key)) {
          details.skipped++;
          continue;
        }
        seen.add(key);
        const normalized = englishLanguageProcessor.normalize(item.term);
        const identity = JSON.stringify([normalized, type]);
        let existing = known.get(identity);
        if (existing?.archived) {
          if (!restoreArchived)
            throw new Error('Archived vocabulary requires restoration.');
          const restored = await vocabulary.setArchived(
            { id: existing.id, revision: existing.revision },
            false,
          );
          if (restored.kind === 'left') throw restored.error;
          existing.archived = false;
          existing.revision++;
        }
        const normalizedMeaning = englishLanguageProcessor.normalize(
          item.meaning,
        );
        const sameSense = existing?.meanings.includes(normalizedMeaning);
        const isNewWord = !existing;
        if (!existing || (item.meaning && !sameSense)) {
          const saved = await vocabulary.save({
            word: {
              surfaceForm: item.term,
              type,
              personalNote: '',
              phonetic: item.phonetic,
              partOfSpeech: item.partOfSpeech,
            },
            existingId: existing?.id,
            sense: item.meaning
              ? {
                  kind: 'new',
                  draft: {
                    meaning: item.meaning,
                    definition: '',
                    example: item.example ?? '',
                    exampleTranslation: item.exampleTranslation ?? '',
                    sourceAttribution: item.sourceAttribution,
                  },
                }
              : { kind: 'none' },
          });
          if (saved.kind === 'left') throw saved.error;
          if (!existing) {
            existing = {
              id: saved.value,
              revision: 1,
              normalized,
              type,
              archived: false,
              meanings: [],
              senseRevisions: [],
            };
            known.set(identity, existing);
          }
          if (normalizedMeaning) existing.meanings.push(normalizedMeaning);
          count++;
          if (isNewWord) details.words++;
          if (normalizedMeaning) {
            details.senses++;
            details.cards++;
          }
        } else {
          details.skipped++;
        }
        if (!normalizedMeaning) details.missing++;
        if (deckId && normalizedMeaning) {
          memberships.push({
            term: normalized,
            type,
            meaning: normalizedMeaning,
          });
        }
      }
      if (deckId && memberships.length) {
        for (let start = 0; start < memberships.length; start += 100) {
          const chunk = memberships.slice(start, start + 100);
          const inserted = await tx.execute(
            `INSERT OR IGNORE INTO vocabulary_deck_items (owner_id, deck_id, sense_id, created_at, updated_at) SELECT ?, ?, sense.id, ?, ? FROM json_each(?) input JOIN vocabulary word ON word.owner_id = ? AND word.language_profile_id = ? AND word.normalized_form = json_extract(input.value, '$.term') AND word.type = json_extract(input.value, '$.type') AND word.deleted_at IS NULL JOIN vocabulary_senses sense ON sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.explanation_language = ? AND sense.normalized_meaning = json_extract(input.value, '$.meaning') AND sense.deleted_at IS NULL RETURNING id`,
            [
              scope.ownerId,
              deckId,
              now().toISOString(),
              now().toISOString(),
              JSON.stringify(chunk),
              scope.ownerId,
              scope.languageProfileId,
              explanationLanguage,
            ],
          );
          details.memberships += inserted.rows.length;
        }
      }
      if (actionId) {
        await tx.execute(
          'INSERT INTO vocabulary_import_receipts (owner_id, language_profile_id, action_id, result_count, result_details, deck_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            scope.ownerId,
            scope.languageProfileId,
            actionId,
            count,
            JSON.stringify(details),
            deckId ?? null,
            now().toISOString(),
          ],
        );
        await tx.execute(
          'DELETE FROM vocabulary_import_receipts WHERE owner_id = ? AND language_profile_id = ? AND action_id NOT IN (SELECT action_id FROM vocabulary_import_receipts WHERE owner_id = ? AND language_profile_id = ? ORDER BY created_at DESC, action_id DESC LIMIT 128)',
          [
            scope.ownerId,
            scope.languageProfileId,
            scope.ownerId,
            scope.languageProfileId,
          ],
        );
      }
    });
    return { kind: 'right' as const, value: { count, deckId, details } };
  } catch (cause) {
    return {
      kind: 'left' as const,
      error: {
        code:
          cause instanceof ImportPreviewChanged
            ? ('conflict' as const)
            : ('storage' as const),
        cause,
      },
    };
  }
}
