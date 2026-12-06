import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import { optionalText } from '@/data/mappers/vocabulary/vocabulary-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import { reviewFailure, reviewRatings } from '@/domain/entities/review/review';
import type {
  ReviewCard,
  ReviewDeckItem,
  ReviewDeckStats,
  ReviewDirection,
  ReviewLog,
  ReviewRating,
  ReviewResult,
} from '@/domain/entities/review/review';
import type { ReviewIntervalPreviews } from '@/domain/entities/review/study';
import { vocabularyTypes } from '@/domain/entities/vocabulary/vocabulary';
import type { VocabularyType } from '@/domain/entities/vocabulary/vocabulary';
import type { ReviewRepository } from '@/domain/repositories/review-repository';
import {
  ebbinghausRetention,
  ebbinghausStabilityDays,
  formatReviewInterval,
  previewInterval,
  scheduleReview,
} from '@/domain/use-cases/review/schedule';
import {
  decodeFsrsState,
  encodeFsrsState,
  replayLegacyForFsrs,
  scheduleFsrs,
} from '@/domain/use-cases/review/fsrs';

export type ReviewScheduleEngine = 'legacy-srs' | 'fsrs';

function success<T>(value: T) {
  return { kind: 'right', value } as const;
}

function directionValue(value: unknown): ReviewDirection {
  if (value === 'targetToExplanation' || value === 'explanationToTarget') {
    return value;
  }
  throw new Error('Invalid review direction.');
}

function ratingValue(value: unknown): ReviewRating {
  const match = reviewRatings.find(item => item === value);
  if (!match) {
    throw new Error('Invalid review rating.');
  }
  return match;
}

function wordTypeValue(value: unknown): VocabularyType {
  const match = vocabularyTypes.find(item => item === value);
  if (!match) {
    throw new Error('Invalid vocabulary type.');
  }
  return match;
}

export function mapReviewCard(row: SqliteRow): ReviewCard {
  return {
    id: readerText(row, 'id'),
    vocabularyId: readerText(row, 'vocabulary_id'),
    senseId: readerText(row, 'sense_id'),
    direction: directionValue(row.direction),
    dueAt: readerText(row, 'due_at'),
    intervalDays: readerInteger(row, 'interval_days'),
    repetitions: readerInteger(row, 'repetitions'),
    lapses: readerInteger(row, 'lapses'),
    lastReviewedAt: optionalText(row, 'last_reviewed_at'),
    revision: readerInteger(row, 'revision'),
    surfaceForm: readerText(row, 'surface_form'),
    type: wordTypeValue(row.type),
    phonetic: optionalText(row, 'phonetic') ?? undefined,
    partOfSpeech: optionalText(row, 'part_of_speech') ?? undefined,
    personalNote: readerText(row, 'personal_note'),
    meaning: readerText(row, 'meaning'),
    definition: readerText(row, 'definition'),
    example: readerText(row, 'example'),
    exampleTranslation: readerText(row, 'example_translation'),
  };
}

function mapReviewLog(row: SqliteRow): ReviewLog {
  return {
    id: readerText(row, 'id'),
    cardId: readerText(row, 'card_id'),
    actionId: readerText(row, 'action_id'),
    rating: ratingValue(row.rating),
    reviewedAt: readerText(row, 'reviewed_at'),
    previousDueAt: readerText(row, 'previous_due_at'),
    nextDueAt: readerText(row, 'next_due_at'),
    intervalDays: readerInteger(row, 'interval_days'),
  };
}

function nullableCount(row: SqliteRow | undefined, column: string): number {
  if (!row || typeof row[column] !== 'number') {
    return 0;
  }
  return readerInteger(row, column);
}

export const reviewOccurrenceMatches = `occ.owner_id = card.owner_id
  AND occ.vocabulary_id = card.vocabulary_id AND occ.deleted_at IS NULL
  AND mat.deleted_at IS NULL AND mat.archived = 0
  AND mat.language_profile_id = card.language_profile_id
  AND occ.content_version = mat.content_version
  AND (occ.sense_id = card.sense_id OR (occ.sense_id IS NULL AND
    (SELECT count(*) FROM vocabulary_senses candidate WHERE candidate.owner_id = occ.owner_id
     AND candidate.vocabulary_id = occ.vocabulary_id AND candidate.deleted_at IS NULL
     AND length(trim(candidate.meaning)) > 0) = 1))`;

export function buildScopeFilter(
  materialId?: string,
  tag?: string,
  deckId?: string,
): {
  clause: string;
  params: (string | number)[];
} {
  if (deckId)
    return {
      clause: `AND EXISTS (SELECT 1 FROM vocabulary_deck_items item JOIN vocabulary_decks deck ON deck.owner_id = item.owner_id AND deck.id = item.deck_id WHERE item.owner_id = card.owner_id AND item.sense_id = card.sense_id AND item.deck_id = ? AND item.deleted_at IS NULL AND deck.deleted_at IS NULL AND deck.archived = 0 AND deck.language_profile_id = card.language_profile_id)`,
      params: [deckId],
    };
  if (materialId) {
    return {
      clause: `AND EXISTS (
        SELECT 1 FROM vocabulary_occurrences occ
        JOIN materials mat ON mat.owner_id = occ.owner_id AND mat.id = occ.material_id
        WHERE ${reviewOccurrenceMatches}
          AND occ.material_id = ?
      )`,
      params: [materialId],
    };
  }
  if (tag) {
    return {
      clause: `AND EXISTS (
        SELECT 1 FROM vocabulary_occurrences occ
        JOIN materials mat ON mat.owner_id = occ.owner_id AND mat.id = occ.material_id
        WHERE ${reviewOccurrenceMatches}
          AND EXISTS (
            SELECT 1 FROM json_each(mat.tags) jt
            WHERE lower(trim(jt.value)) = lower(trim(?))
          )
      )`,
      params: [tag],
    };
  }
  return { clause: '', params: [] };
}

export const cardColumns = `card.id, card.vocabulary_id, card.sense_id, card.direction, card.due_at,
  card.interval_days, card.repetitions, card.lapses, card.last_reviewed_at, card.revision,
  word.surface_form, word.type, word.phonetic, word.part_of_speech, word.personal_note,
  sense.meaning, sense.definition, sense.example, sense.example_translation`;

const logColumns =
  'id, card_id, action_id, rating, reviewed_at, previous_due_at, next_due_at, interval_days';

/** Selects the same FSRS state or legacy fallback for previews and committed ratings. */
async function loadFsrsState(
  db: SqliteExecutor,
  ownerId: string,
  card: ReviewCard,
  engine: ReviewScheduleEngine,
) {
  if (engine === 'legacy-srs') return null;
  const {
    rows: [memory],
  } = await db.execute(
    'SELECT scheduler_state FROM review_cards WHERE owner_id = ? AND id = ?',
    [ownerId, card.id],
  );
  const state =
    typeof memory?.scheduler_state === 'string'
      ? decodeFsrsState(memory.scheduler_state)
      : null;
  if (
    state &&
    (state.last_review?.toISOString() ?? null) === card.lastReviewedAt
  )
    return state;
  const { rows } = await db.execute(
    `SELECT ${logColumns} FROM effective_review_logs WHERE owner_id = ? AND card_id = ?`,
    [ownerId, card.id],
  );
  // Incomplete history stays on the legacy scheduler.
  return replayLegacyForFsrs(card, rows.map(mapReviewLog));
}

/** Produces read-only rating previews for the card and the current clock snapshot. */
export async function previewReviewIntervals(
  db: SqliteExecutor,
  ownerId: string,
  card: ReviewCard,
  engine: ReviewScheduleEngine,
  time: Date,
): Promise<ReviewIntervalPreviews> {
  const state = await loadFsrsState(db, ownerId, card, engine);
  const preview = (rating: ReviewRating) =>
    state
      ? formatReviewInterval(
          scheduleFsrs(state, rating, time).due.toISOString(),
          time,
        )
      : previewInterval(card, rating, time);
  return {
    again: preview('again'),
    hard: preview('hard'),
    good: preview('good'),
    easy: preview('easy'),
  };
}

export function createSqliteReviewRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  engine: ReviewScheduleEngine = 'legacy-srs',
): ReviewRepository {
  const { ownerId, languageProfileId } = scope;

  async function transact<T>(
    action: (tx: SqliteExecutor) => Promise<ReviewResult<T>>,
  ): Promise<ReviewResult<T>> {
    try {
      let result: ReviewResult<T> | undefined;
      await database.transaction(async tx => {
        result = await action(tx);
      });
      return result ?? reviewFailure('storage');
    } catch {
      return reviewFailure('storage');
    }
  }

  async function readCardById(
    tx: SqliteExecutor,
    cardId: string,
    activeOnly: boolean,
  ) {
    const source = activeOnly ? 'active_review_cards' : 'review_cards';
    const {
      rows: [row],
    } = await tx.execute(
      `SELECT ${cardColumns}
       FROM ${source} card
       JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
       JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id
         AND sense.vocabulary_id = card.vocabulary_id AND sense.id = card.sense_id
       WHERE card.owner_id = ? AND word.language_profile_id = ? AND card.id = ?`,
      [ownerId, languageProfileId, cardId],
    );
    return row ? mapReviewCard(row) : null;
  }

  return {
    dueQueue(options) {
      const normalized =
        typeof options === 'number' ? { limit: options } : options ?? {};
      const { limit, materialId, tag, deckId } = normalized;
      return transact(async tx => {
        const {
          rows: [profile],
        } = await tx.execute(
          `SELECT daily_review_goal FROM language_profiles
           WHERE owner_id = ? AND id = ? AND deleted_at IS NULL`,
          [ownerId, languageProfileId],
        );
        if (!profile) {
          return reviewFailure('notFound');
        }
        const dailyGoal = readerInteger(profile, 'daily_review_goal');
        const effectiveLimit = limit ?? dailyGoal;
        const currentNow = now();
        const nowIso = currentNow.toISOString();
        const { clause: scopeClause, params: scopeFilterParams } =
          buildScopeFilter(materialId, tag, deckId);
        const scopeParams = [ownerId, languageProfileId, ...scopeFilterParams];

        const { rows: allCardRows } = await tx.execute(
          `SELECT
             card.due_at,
             card.interval_days,
             card.repetitions,
             card.lapses,
             card.last_reviewed_at,
             word.status AS word_status
           FROM active_review_cards card
           JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
           WHERE card.owner_id = ? AND card.language_profile_id = ? ${scopeClause}`,
          scopeParams,
        );

        let newCount = 0;
        let learningCount = 0;
        let reviewingCount = 0;
        let dueCount = 0;
        let masteredCount = 0;
        let intervalSum = 0;
        let stabilitySum = 0;
        let stabilityCardCount = 0;
        let retentionSum = 0;
        let atRiskCount = 0;

        for (const row of allCardRows) {
          const dueAt = readerText(row, 'due_at');
          const intervalDays = readerInteger(row, 'interval_days');
          const repetitions = readerInteger(row, 'repetitions');
          const lapses = readerInteger(row, 'lapses');
          const lastReviewedAt = optionalText(row, 'last_reviewed_at');
          const wordStatus = readerText(row, 'word_status');

          const isDue = dueAt <= nowIso;
          if (isDue) dueCount += 1;

          const isMastered =
            wordStatus === 'mastered' ||
            wordStatus === 'familiar' ||
            intervalDays >= 21;
          const isNew =
            !isMastered && repetitions === 0 && lastReviewedAt === null;

          if (isMastered) {
            masteredCount += 1;
          } else {
            learningCount += 1;
            if (isNew) {
              newCount += 1;
            } else if (intervalDays >= 7) {
              reviewingCount += 1;
            }
          }

          const cardMetrics = {
            dueAt,
            intervalDays,
            repetitions,
            lapses,
            lastReviewedAt,
          };
          const retention = ebbinghausRetention(cardMetrics, currentNow);
          retentionSum += retention;
          intervalSum += intervalDays;

          const stability = ebbinghausStabilityDays(cardMetrics);
          if (stability > 0) {
            stabilitySum += stability;
            stabilityCardCount += 1;
          }
          if (!isNew && (retention < 0.85 || isDue)) {
            atRiskCount += 1;
          }
        }

        const totalCount = allCardRows.length;
        const {
          rows: [logSummaryRow],
        } = await tx.execute(
          `SELECT
             count(*) AS total_reviews,
             sum(CASE WHEN log.rating = 'again' THEN 1 ELSE 0 END) AS again_count,
             sum(CASE WHEN log.rating = 'hard' THEN 1 ELSE 0 END) AS hard_count,
             sum(CASE WHEN log.rating = 'good' THEN 1 ELSE 0 END) AS good_count,
             sum(CASE WHEN log.rating = 'easy' THEN 1 ELSE 0 END) AS easy_count
           FROM effective_review_logs log
           JOIN active_review_cards card ON card.owner_id = log.owner_id AND card.id = log.card_id
           WHERE card.owner_id = ? AND card.language_profile_id = ? ${scopeClause}`,
          scopeParams,
        );

        const totalReviews = nullableCount(logSummaryRow, 'total_reviews');
        const againCount = nullableCount(logSummaryRow, 'again_count');
        const hardCount = nullableCount(logSummaryRow, 'hard_count');
        const goodCount = nullableCount(logSummaryRow, 'good_count');
        const easyCount = nullableCount(logSummaryRow, 'easy_count');
        const retentionRate =
          totalReviews > 0
            ? Math.round(((totalReviews - againCount) / totalReviews) * 100)
            : null;

        const stats: ReviewDeckStats = {
          newCount,
          learningCount,
          reviewingCount,
          dueCount,
          masteredCount,
          totalCount,
          totalReviews,
          againCount,
          hardCount,
          goodCount,
          easyCount,
          retentionRate,
          avgIntervalDays:
            totalCount > 0 ? Number((intervalSum / totalCount).toFixed(1)) : 0,
          avgStabilityDays:
            stabilityCardCount > 0
              ? Number((stabilitySum / stabilityCardCount).toFixed(1))
              : 0,
          avgRetentionPercent:
            totalCount > 0
              ? Math.round((retentionSum / totalCount) * 100)
              : 100,
          atRiskCount,
        };

        const { rows } = await tx.execute(
          `SELECT ${cardColumns}
           FROM active_review_cards card
           JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
           JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id
             AND sense.vocabulary_id = card.vocabulary_id AND sense.id = card.sense_id
           WHERE card.owner_id = ? AND card.language_profile_id = ? AND card.due_at <= ? ${scopeClause}
           ORDER BY card.due_at ASC, card.id ASC LIMIT ?`,
          [
            ownerId,
            languageProfileId,
            nowIso,
            ...scopeFilterParams,
            effectiveLimit,
          ],
        );

        return success({
          cards: rows.map(mapReviewCard),
          dailyGoal,
          dueTotal: dueCount,
          stats,
        });
      });
    },
    decks() {
      return transact(async tx => {
        const nowIso = now().toISOString();
        const {
          rows: [allRow],
        } = await tx.execute(
          `SELECT
             count(*) AS total_count,
             sum(CASE WHEN due_at <= ? THEN 1 ELSE 0 END) AS due_count
           FROM active_review_cards
           WHERE owner_id = ? AND language_profile_id = ?`,
          [nowIso, ownerId, languageProfileId],
        );

        const { rows: materialRows } = await tx.execute(
          `SELECT
             mat.id AS id,
             mat.title AS title,
             count(DISTINCT card.id) AS total_count,
             count(DISTINCT CASE WHEN card.due_at <= ? THEN card.id END) AS due_count
           FROM materials mat
           LEFT JOIN vocabulary_occurrences occ
             ON occ.owner_id = mat.owner_id
             AND occ.material_id = mat.id
             AND occ.deleted_at IS NULL
           LEFT JOIN active_review_cards card
             ON card.owner_id = occ.owner_id
             AND card.language_profile_id = mat.language_profile_id
             AND ${reviewOccurrenceMatches}
           WHERE mat.owner_id = ?
             AND mat.language_profile_id = ?
             AND mat.deleted_at IS NULL
             AND mat.archived = 0
           GROUP BY mat.id, mat.title
           ORDER BY due_count DESC, total_count DESC, mat.updated_at DESC`,
          [nowIso, ownerId, languageProfileId],
        );

        const { rows: topicRows } = await tx.execute(
          `SELECT
             lower(trim(jt.value)) AS tag_key,
             min(trim(jt.value)) AS tag_title,
             count(DISTINCT card.id) AS total_count,
             count(DISTINCT CASE WHEN card.due_at <= ? THEN card.id END) AS due_count
           FROM materials mat
           JOIN json_each(mat.tags) jt
           LEFT JOIN vocabulary_occurrences occ
             ON occ.owner_id = mat.owner_id
             AND occ.material_id = mat.id
             AND occ.deleted_at IS NULL
           LEFT JOIN active_review_cards card
             ON card.owner_id = occ.owner_id
             AND card.language_profile_id = mat.language_profile_id
             AND ${reviewOccurrenceMatches}
           WHERE mat.owner_id = ?
             AND mat.language_profile_id = ?
             AND mat.deleted_at IS NULL
             AND mat.archived = 0
             AND length(trim(jt.value)) > 0
           GROUP BY tag_key
           ORDER BY due_count DESC, total_count DESC, tag_title ASC`,
          [nowIso, ownerId, languageProfileId],
        );

        const materials: ReviewDeckItem[] = materialRows.map(row => ({
          id: readerText(row, 'id'),
          title: readerText(row, 'title'),
          totalCount: nullableCount(row, 'total_count'),
          dueCount: nullableCount(row, 'due_count'),
        }));

        const topics: ReviewDeckItem[] = topicRows.map(row => ({
          id: readerText(row, 'tag_title'),
          title: readerText(row, 'tag_title'),
          totalCount: nullableCount(row, 'total_count'),
          dueCount: nullableCount(row, 'due_count'),
        }));

        return success({
          all: {
            totalCount: nullableCount(allRow, 'total_count'),
            dueCount: nullableCount(allRow, 'due_count'),
          },
          materials,
          topics,
        });
      });
    },
    rate(input) {
      return transact(async tx => {
        const {
          rows: [existingLog],
        } = await tx.execute(
          `SELECT ${logColumns} FROM review_logs WHERE owner_id = ? AND action_id = ?`,
          [ownerId, input.actionId],
        );
        if (existingLog) {
          const log = mapReviewLog(existingLog);
          if (log.cardId !== input.cardId) {
            return reviewFailure('conflict');
          }
          const card = await readCardById(tx, input.cardId, false);
          return card ? success({ card, log }) : reviewFailure('notFound');
        }

        const currentCard = await readCardById(tx, input.cardId, true);
        if (!currentCard) {
          return reviewFailure('notFound');
        }
        if (currentCard.revision !== input.revision) {
          return reviewFailure('conflict');
        }

        const time = now();
        let scheduled = scheduleReview(currentCard, input.rating, time);
        let schedulerState: string | null = null;
        const fsrsCard = await loadFsrsState(tx, ownerId, currentCard, engine);
        if (fsrsCard) {
          const next = scheduleFsrs(fsrsCard, input.rating, time);
          schedulerState = encodeFsrsState(next);
          scheduled = {
            ...scheduled,
            nextDueAt: next.due.toISOString(),
            intervalDays: next.scheduled_days,
            repetitions: next.reps,
            lapses: next.lapses,
          };
        }
        const {
          rows: [updatedRow],
        } = await tx.execute(
          `UPDATE review_cards
           SET due_at = ?, interval_days = ?, repetitions = ?, lapses = ?,
               last_reviewed_at = ?, updated_at = ?, scheduler_state = coalesce(?, scheduler_state), revision = revision + 1
           WHERE owner_id = ? AND id = ? AND revision = ? AND deleted_at IS NULL
           RETURNING id`,
          [
            scheduled.nextDueAt,
            scheduled.intervalDays,
            scheduled.repetitions,
            scheduled.lapses,
            scheduled.reviewedAt,
            scheduled.reviewedAt,
            schedulerState,
            ownerId,
            input.cardId,
            input.revision,
          ],
        );
        if (!updatedRow) {
          return reviewFailure('conflict');
        }

        const {
          rows: [insertedLog],
        } = await tx.execute(
          `INSERT INTO review_logs
             (owner_id, card_id, action_id, rating, reviewed_at, previous_due_at, next_due_at, interval_days, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           RETURNING ${logColumns}`,
          [
            ownerId,
            input.cardId,
            input.actionId,
            input.rating,
            scheduled.reviewedAt,
            scheduled.previousDueAt,
            scheduled.nextDueAt,
            scheduled.intervalDays,
            scheduled.reviewedAt,
          ],
        );
        const updatedCard = await readCardById(tx, input.cardId, true);
        if (!updatedCard || !insertedLog) {
          throw new Error('Review outcome could not be loaded.');
        }
        return success({
          card: updatedCard,
          log: mapReviewLog(insertedLog),
        });
      });
    },
    logs(cardId) {
      return transact(async tx => {
        const card = await readCardById(tx, cardId, false);
        if (!card) {
          return reviewFailure('notFound');
        }
        const { rows } = await tx.execute(
          `SELECT ${logColumns} FROM effective_review_logs
           WHERE owner_id = ? AND card_id = ?
           ORDER BY reviewed_at DESC, id DESC`,
          [ownerId, cardId],
        );
        return success(rows.map(mapReviewLog));
      });
    },
  };
}
