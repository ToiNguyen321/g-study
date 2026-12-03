import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteParameter,
} from '@/data/datasources/local/sqlite/database';
import {
  flag,
  integer,
  mapOccurrence,
  mapSense,
  mapWord,
  optionalText,
  text,
  wordStatus,
} from '@/data/mappers/vocabulary/vocabulary-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import type {
  ReaderVocabulary,
  VocabularyDetail,
  VocabularySense,
  VocabularySource,
  VocabularyType,
  WordRevision,
} from '@/domain/entities/vocabulary/vocabulary';
import type {
  PreparedSense,
  VocabularyRepository,
  VocabularyResult,
} from '@/domain/repositories/vocabulary-repository';
import { isExactSelection } from '@/domain/use-cases/reader/selection';

const wordScope =
  'word.owner_id = ? AND word.language_profile_id = ? AND word.deleted_at IS NULL';
const columns = `word.id, word.surface_form, word.type, word.status, word.archived, word.revision,
  (SELECT sense.meaning FROM vocabulary_senses sense
    WHERE sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.deleted_at IS NULL
    ORDER BY sense.created_at, sense.id LIMIT 1) AS first_meaning,
  (SELECT count(*) FROM vocabulary_senses sense
    WHERE sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id AND sense.deleted_at IS NULL) AS sense_count`;
const senseColumns =
  'id, revision, explanation_language, meaning, definition, example, example_translation';

function saved<T>(value: T) {
  return { kind: 'right', value } as const;
}

export function createSqliteVocabularyRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  explanationLanguage: string,
  now: () => Date,
): VocabularyRepository {
  const scopeParams = [scope.ownerId, scope.languageProfileId];

  async function transact<T>(
    action: (tx: SqliteExecutor) => Promise<VocabularyResult<T>>,
  ): Promise<VocabularyResult<T>> {
    try {
      let result: VocabularyResult<T> | undefined;
      await database.transaction(async tx => {
        result = await action(tx);
      });
      if (!result) {
        throw new Error('Vocabulary transaction returned no result.');
      }
      return result;
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  async function wordByIdentity(
    tx: SqliteExecutor,
    normalized: string,
    type: VocabularyType,
  ) {
    const {
      rows: [row],
    } = await tx.execute(
      `SELECT word.id, word.archived FROM vocabulary word WHERE ${wordScope}
       AND word.normalized_form = ? AND word.type = ?`,
      [...scopeParams, normalized, type],
    );
    return row
      ? { id: text(row, 'id'), archived: flag(row, 'archived') }
      : null;
  }

  async function wordById(tx: SqliteExecutor, id: string) {
    const {
      rows: [row],
    } = await tx.execute(
      `SELECT ${columns}, word.personal_note, word.lemma, word.phonetic, word.part_of_speech
       FROM vocabulary word WHERE ${wordScope} AND word.id = ?`,
      [...scopeParams, id],
    );
    return row
      ? {
          ...mapWord(row),
          personalNote: text(row, 'personal_note'),
          lemma: optionalText(row, 'lemma') ?? undefined,
          phonetic: optionalText(row, 'phonetic') ?? undefined,
          partOfSpeech: optionalText(row, 'part_of_speech') ?? undefined,
        }
      : null;
  }

  async function detail(
    tx: SqliteExecutor,
    id: string,
  ): Promise<VocabularyResult<VocabularyDetail>> {
    const word = await wordById(tx, id);
    if (!word) {
      return { kind: 'left', error: { code: 'notFound' } };
    }
    const parameters = [scope.ownerId, id];
    const senses = (
      await tx.execute(
        `SELECT ${senseColumns} FROM vocabulary_senses WHERE owner_id = ? AND vocabulary_id = ?
       AND deleted_at IS NULL ORDER BY created_at, id`,
        parameters,
      )
    ).rows.map(mapSense);
    const occurrences = (
      await tx.execute(
        `SELECT occurrence.id, occurrence.sense_id, occurrence.material_id, occurrence.segment_id,
        occurrence.content_version, occurrence.start_offset, occurrence.end_offset,
        occurrence.selected_text, occurrence.context_snapshot, material.title AS material_title,
        (material.deleted_at IS NULL AND material.archived = 0 AND segment.deleted_at IS NULL
         AND material.content_version = occurrence.content_version) AS current_source
       FROM vocabulary_occurrences occurrence
       JOIN materials material ON material.owner_id = occurrence.owner_id AND material.id = occurrence.material_id
       JOIN segments segment ON segment.owner_id = occurrence.owner_id AND segment.id = occurrence.segment_id
        AND segment.material_id = occurrence.material_id AND segment.content_version = occurrence.content_version
       WHERE occurrence.owner_id = ? AND occurrence.vocabulary_id = ? AND occurrence.deleted_at IS NULL
       ORDER BY occurrence.created_at DESC, occurrence.id`,
        parameters,
      )
    ).rows.map(mapOccurrence);
    const {
      rows: [due],
    } = await tx.execute(
      'SELECT min(due_at) AS due_at FROM active_review_cards WHERE owner_id = ? AND vocabulary_id = ?',
      parameters,
    );
    return saved({
      ...word,
      senses,
      occurrences,
      nextDueAt: optionalText(due, 'due_at'),
    });
  }

  async function validatedContext(
    tx: SqliteExecutor,
    source: VocabularySource,
  ): Promise<VocabularyResult<string>> {
    const {
      rows: [row],
    } = await tx.execute(
      `SELECT segment.text FROM materials material
       JOIN segments segment ON segment.owner_id = material.owner_id AND segment.material_id = material.id
        AND segment.content_version = material.content_version AND segment.deleted_at IS NULL
       WHERE material.owner_id = ? AND material.language_profile_id = ? AND material.id = ?
        AND material.content_version = ? AND material.archived = 0 AND material.deleted_at IS NULL
        AND segment.id = ?`,
      [
        ...scopeParams,
        source.materialId,
        source.contentVersion,
        source.segmentId,
      ],
    );
    if (!row) {
      return { kind: 'left', error: { code: 'staleSource' } };
    }
    const context = text(row, 'text');
    return isExactSelection(context, source)
      ? saved(context)
      : { kind: 'left', error: { code: 'invalidSelection' } };
  }

  async function senseById(
    tx: SqliteExecutor,
    wordId: string,
    senseId: string,
  ) {
    const {
      rows: [row],
    } = await tx.execute(
      `SELECT ${senseColumns} FROM vocabulary_senses
       WHERE owner_id = ? AND vocabulary_id = ? AND id = ? AND deleted_at IS NULL`,
      [scope.ownerId, wordId, senseId],
    );
    return row ? mapSense(row) : null;
  }

  async function saveSense(
    tx: SqliteExecutor,
    wordId: string,
    sense: PreparedSense,
    timestamp: string,
    original?: Pick<VocabularySense, 'id' | 'revision'>,
  ): Promise<VocabularyResult<VocabularySense>> {
    const {
      rows: [duplicate],
    } = await tx.execute(
      `SELECT id FROM vocabulary_senses WHERE owner_id = ? AND vocabulary_id = ?
       AND explanation_language = ? AND normalized_meaning = ? AND deleted_at IS NULL`,
      [scope.ownerId, wordId, explanationLanguage, sense.normalizedMeaning],
    );
    if (duplicate && duplicate.id !== original?.id) {
      return { kind: 'left', error: { code: 'duplicateSense' } };
    }
    const values = [
      sense.meaning,
      sense.normalizedMeaning,
      sense.definition,
      sense.example,
      sense.exampleTranslation,
    ];
    const {
      rows: [row],
    } = original
      ? await tx.execute(
          `UPDATE vocabulary_senses
       SET meaning = ?, normalized_meaning = ?, definition = ?, example = ?, example_translation = ?,
         updated_at = ?, revision = revision + 1
       WHERE owner_id = ? AND vocabulary_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL
       RETURNING ${senseColumns}`,
          [
            ...values,
            timestamp,
            scope.ownerId,
            wordId,
            original.id,
            original.revision,
          ],
        )
      : await tx.execute(
          `INSERT INTO vocabulary_senses
        (meaning, normalized_meaning, definition, example, example_translation,
          owner_id, vocabulary_id, explanation_language, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${senseColumns}`,
          [
            ...values,
            scope.ownerId,
            wordId,
            explanationLanguage,
            timestamp,
            timestamp,
          ],
        );
    if (!row) {
      return { kind: 'left', error: { code: 'conflict' } };
    }
    const updated = mapSense(row);
    if (!original) {
      await tx.execute(
        `INSERT INTO review_cards
         (owner_id, vocabulary_id, sense_id, direction, due_at, created_at, updated_at)
         VALUES (?, ?, ?, 'targetToExplanation', ?, ?, ?)`,
        [scope.ownerId, wordId, updated.id, timestamp, timestamp, timestamp],
      );
    }
    return saved(updated);
  }

  async function attachOccurrence(
    tx: SqliteExecutor,
    wordId: string,
    senseId: string | null,
    source: VocabularySource,
    context: string,
    timestamp: string,
  ) {
    await tx.execute(
      `INSERT INTO vocabulary_occurrences
       (owner_id, vocabulary_id, sense_id, material_id, segment_id, content_version, start_offset, end_offset,
        selected_text, context_snapshot, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (owner_id, vocabulary_id, segment_id, start_offset, end_offset)
        WHERE deleted_at IS NULL
       DO UPDATE SET sense_id = excluded.sense_id, updated_at = excluded.updated_at,
        revision = vocabulary_occurrences.revision + 1
       WHERE excluded.sense_id IS NOT NULL AND excluded.sense_id IS NOT vocabulary_occurrences.sense_id`,
      [
        scope.ownerId,
        wordId,
        senseId,
        source.materialId,
        source.segmentId,
        source.contentVersion,
        source.start,
        source.end,
        source.text,
        context,
        timestamp,
        timestamp,
      ],
    );
  }

  function patch(
    original: WordRevision,
    changes: string,
    values: SqliteParameter[],
    allowArchived = false,
  ) {
    return transact<void>(async tx => {
      const word = await wordById(tx, original.id);
      if (!word) {
        return { kind: 'left', error: { code: 'notFound' } };
      }
      if (word.revision !== original.revision) {
        return { kind: 'left', error: { code: 'conflict' } };
      }
      if (!allowArchived && word.archived) {
        return { kind: 'left', error: { code: 'archived' } };
      }
      await tx.execute(
        `UPDATE vocabulary AS word SET ${changes}, updated_at = ?, revision = revision + 1
         WHERE ${wordScope} AND word.id = ?`,
        [...values, now().toISOString(), ...scopeParams, original.id],
      );
      return saved(undefined);
    });
  }

  return {
    list({ archived, status, query, materialId }) {
      return transact(async tx => {
        const { rows } = await tx.execute(
          `SELECT ${columns} FROM vocabulary word WHERE ${wordScope}
           AND word.archived = ? AND (? IS NULL OR word.status = ?)
           AND (? = '' OR instr(word.normalized_form, ?) > 0 OR EXISTS (
             SELECT 1 FROM vocabulary_senses sense WHERE sense.owner_id = word.owner_id
              AND sense.vocabulary_id = word.id AND sense.deleted_at IS NULL
              AND instr(sense.normalized_meaning, ?) > 0
           )) AND (? IS NULL OR EXISTS (
             SELECT 1 FROM vocabulary_occurrences occurrence
             WHERE occurrence.owner_id = word.owner_id AND occurrence.vocabulary_id = word.id
              AND occurrence.material_id = ? AND occurrence.deleted_at IS NULL
           )) ORDER BY word.updated_at DESC, word.id`,
          [
            ...scopeParams,
            Number(archived),
            status ?? null,
            status ?? null,
            query,
            query,
            materialId ?? null,
            materialId ?? null,
            query,
          ],
        );
        return saved(rows.map(mapWord));
      });
    },
    get(id) {
      return transact(tx => detail(tx, id));
    },
    find(normalized, type) {
      return transact<VocabularyDetail | null>(async tx => {
        const word = await wordByIdentity(tx, normalized, type);
        return word ? detail(tx, word.id) : saved(null);
      });
    },
    save({ word, existingId, sense, source }) {
      return transact<string>(async tx => {
        const duplicate = await wordByIdentity(
          tx,
          word.normalizedForm,
          word.type,
        );
        if (duplicate && duplicate.id !== existingId) {
          return {
            kind: 'left',
            error: { code: 'duplicateWord', existingId: duplicate.id },
          };
        }
        if (existingId && !duplicate) {
          return { kind: 'left', error: { code: 'conflict' } };
        }
        if (duplicate?.archived) {
          return { kind: 'left', error: { code: 'archived' } };
        }
        const context = source ? await validatedContext(tx, source) : null;
        if (context?.kind === 'left') {
          return context;
        }
        if (
          sense.kind === 'existing' &&
          (!duplicate || !(await senseById(tx, duplicate.id, sense.id)))
        ) {
          return { kind: 'left', error: { code: 'notFound' } };
        }
        const timestamp = now().toISOString();
        let wordId = duplicate?.id;
        if (wordId === undefined) {
          const {
            rows: [inserted],
          } = await tx.execute(
            `INSERT INTO vocabulary
             (owner_id, language_profile_id, surface_form, normalized_form, type, personal_note, lemma, phonetic, part_of_speech, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
            [
              ...scopeParams,
              word.surfaceForm,
              word.normalizedForm,
              word.type,
              word.personalNote,
              word.lemma ?? null,
              word.phonetic ?? null,
              word.partOfSpeech ?? null,
              timestamp,
              timestamp,
            ],
          );
          if (!inserted) {
            throw new Error('Vocabulary record was not created.');
          }
          wordId = text(inserted, 'id');
        }
        let senseId = sense.kind === 'existing' ? sense.id : null;
        if (sense.kind === 'new') {
          const result = await saveSense(
            tx,
            wordId,
            {
              ...sense.draft,
              // Reader-originated senses use the exact saved sentence as their example.
              example:
                sense.draft.example ||
                (context?.kind === 'right' ? context.value : ''),
            },
            timestamp,
          );
          if (result.kind === 'left') {
            if (!duplicate) {
              throw new Error('Initial vocabulary sense could not be created.');
            }
            return result;
          }
          senseId = result.value.id;
        }
        if (source && context?.kind === 'right') {
          await attachOccurrence(
            tx,
            wordId,
            senseId,
            source,
            context.value,
            timestamp,
          );
        }
        return saved(wordId);
      });
    },
    updateWord(original, word) {
      return transact<void>(async tx => {
        const current = await wordById(tx, original.id);
        if (!current) {
          return { kind: 'left', error: { code: 'notFound' } };
        }
        if (current.revision !== original.revision || current.archived) {
          return {
            kind: 'left',
            error: { code: current.archived ? 'archived' : 'conflict' },
          };
        }
        const duplicate = await wordByIdentity(
          tx,
          word.normalizedForm,
          word.type,
        );
        if (duplicate && duplicate.id !== current.id) {
          return {
            kind: 'left',
            error: { code: 'duplicateWord', existingId: duplicate.id },
          };
        }
        await tx.execute(
          `UPDATE vocabulary AS word SET surface_form = ?, normalized_form = ?, type = ?, personal_note = ?,
           lemma = ?, phonetic = ?, part_of_speech = ?, updated_at = ?, revision = revision + 1
           WHERE ${wordScope} AND word.id = ?`,
          [
            word.surfaceForm,
            word.normalizedForm,
            word.type,
            word.personalNote,
            word.lemma ?? null,
            word.phonetic ?? null,
            word.partOfSpeech ?? null,
            now().toISOString(),
            ...scopeParams,
            original.id,
          ],
        );
        return saved(undefined);
      });
    },
    saveSense(wordId, sense, original) {
      return transact(async tx => {
        const word = await wordById(tx, wordId);
        if (!word) {
          return { kind: 'left', error: { code: 'notFound' } };
        }
        return word.archived
          ? { kind: 'left', error: { code: 'archived' } }
          : saveSense(tx, wordId, sense, now().toISOString(), original);
      });
    },
    setStatus: (original, status) => patch(original, 'status = ?', [status]),
    setArchived: (original, archived) =>
      patch(original, 'archived = ?', [Number(archived)], true),
    readerVocabulary(materialId, contentVersion) {
      return transact<ReaderVocabulary>(async tx => {
        const terms = (
          await tx.execute(
            `SELECT word.id AS vocabulary_id, word.normalized_form, word.status FROM vocabulary word
           WHERE ${wordScope} AND word.archived = 0 ORDER BY word.id`,
            scopeParams,
          )
        ).rows.map(row => ({
          normalizedForm: text(row, 'normalized_form'),
          vocabularyId: text(row, 'vocabulary_id'),
          status: wordStatus(row),
        }));
        const occurrences = (
          await tx.execute(
            `SELECT occurrence.segment_id, occurrence.start_offset, occurrence.end_offset,
             occurrence.selected_text, word.id AS vocabulary_id, word.status, sense.meaning AS linked_meaning
           FROM vocabulary_occurrences occurrence JOIN vocabulary word
             ON word.owner_id = occurrence.owner_id AND word.id = occurrence.vocabulary_id
           LEFT JOIN vocabulary_senses sense ON sense.owner_id = occurrence.owner_id
             AND sense.vocabulary_id = occurrence.vocabulary_id
             AND sense.id = occurrence.sense_id AND sense.deleted_at IS NULL
           WHERE ${wordScope} AND word.archived = 0 AND occurrence.deleted_at IS NULL
             AND occurrence.material_id = ? AND occurrence.content_version = ?
           ORDER BY occurrence.start_offset, occurrence.end_offset, occurrence.id`,
            [...scopeParams, materialId, contentVersion],
          )
        ).rows.map(row => ({
          segmentId: text(row, 'segment_id'),
          vocabularyId: text(row, 'vocabulary_id'),
          start: integer(row, 'start_offset'),
          end: integer(row, 'end_offset'),
          text: text(row, 'selected_text'),
          status: wordStatus(row),
          meaning: optionalText(row, 'linked_meaning'),
        }));
        return saved({ terms, occurrences });
      });
    },
  };
}
