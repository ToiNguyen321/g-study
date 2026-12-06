import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteRow,
} from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import { reviewFailure, reviewRatings } from '@/domain/entities/review/review';
import type { ReviewCard, ReviewResult } from '@/domain/entities/review/review';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import { studyFilters } from '@/domain/entities/review/study';
import type {
  StudyConfig,
  StudyPreview,
  StudyRepository,
  StudySession,
  StudyState,
} from '@/domain/entities/review/study';

import {
  buildScopeFilter,
  cardColumns,
  createSqliteReviewRepository,
  mapReviewCard,
  previewReviewIntervals,
  reviewOccurrenceMatches,
} from './sqlite-review-repository';
import type { ReviewScheduleEngine } from './sqlite-review-repository';

const right = <T>(value: T) => ({ kind: 'right', value } as const);
const sessionColumns =
  'id, material_id, content_version, tag, vocabulary_id, sense_id, deck_id, mode, reveal, direction, filter, card_limit, status, current_item_id, shuffle_seed';
const cardJoin = `JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
  JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id AND sense.id = card.sense_id
   AND sense.vocabulary_id = card.vocabulary_id`;

function sessionFrom(row: SqliteRow): StudySession {
  const { mode, reveal, direction, status } = row;
  const filter = studyFilters.find(value => value === row.filter);
  if (
    (mode !== 'scheduled' && mode !== 'practice') ||
    (reveal !== 'quick' && reveal !== 'verified') ||
    (direction !== 'targetToExplanation' &&
      direction !== 'explanationToTarget') ||
    (status !== 'active' && status !== 'paused' && status !== 'ended') ||
    !filter
  ) {
    throw new Error('Invalid flashcard session.');
  }
  return {
    id: readerText(row, 'id'),
    deckId: row.deck_id === null ? undefined : readerText(row, 'deck_id'),
    materialId:
      row.material_id === null ? undefined : readerText(row, 'material_id'),
    contentVersion:
      row.content_version === null
        ? null
        : readerInteger(row, 'content_version'),
    tag: row.tag === null ? undefined : readerText(row, 'tag'),
    vocabularyId:
      row.vocabulary_id === null ? undefined : readerText(row, 'vocabulary_id'),
    senseId: row.sense_id === null ? undefined : readerText(row, 'sense_id'),
    shuffle: row.shuffle_seed !== null,
    shuffleSeed:
      row.shuffle_seed === null ? null : readerText(row, 'shuffle_seed'),
    limit: row.card_limit === null ? null : readerInteger(row, 'card_limit'),
    currentItemId:
      row.current_item_id === null ? null : readerText(row, 'current_item_id'),
    mode,
    reveal,
    direction,
    filter,
    status,
  };
}

function eligibleConfig(config: StudyConfig) {
  return (
    (config.mode === 'scheduled' || config.mode === 'practice') &&
    (config.reveal === 'quick' || config.reveal === 'verified') &&
    (config.direction === 'targetToExplanation' ||
      config.direction === 'explanationToTarget') &&
    studyFilters.includes(config.filter) &&
    [config.materialId, config.tag, config.vocabularyId, config.deckId].filter(
      Boolean,
    ).length <= 1 &&
    (!config.senseId || !!config.vocabularyId) &&
    (config.limit === null ||
      (Number.isInteger(config.limit) &&
        config.limit >= 1 &&
        config.limit <= 100))
  );
}

function studyScope(config: StudyConfig) {
  const { clause, params } = buildScopeFilter(
    config.materialId,
    config.tag,
    config.deckId,
  );
  return {
    clause:
      clause +
      (config.vocabularyId ? ' AND card.vocabulary_id = ?' : '') +
      (config.senseId ? ' AND card.sense_id = ?' : ''),
    params: [
      ...params,
      ...(config.vocabularyId ? [config.vocabularyId] : []),
      ...(config.senseId ? [config.senseId] : []),
    ],
  };
}

function snapshot(card: ReviewCard, schedulerState: unknown) {
  return JSON.stringify({
    due_at: card.dueAt,
    interval_days: card.intervalDays,
    repetitions: card.repetitions,
    lapses: card.lapses,
    last_reviewed_at: card.lastReviewedAt,
    scheduler_state: typeof schedulerState === 'string' ? schedulerState : null,
  });
}

export function createSqliteStudyRepository(
  database: SqliteDatabase,
  scope: MaterialScope,
  now: () => Date,
  engine: ReviewScheduleEngine = 'legacy-srs',
): StudyRepository {
  const { ownerId, languageProfileId } = scope;
  const owner = [ownerId, languageProfileId];

  async function transact<T>(
    fn: (db: SqliteExecutor) => Promise<ReviewResult<T>>,
  ) {
    try {
      let result: ReviewResult<T> | undefined;
      await database.transaction(async db => {
        result = await fn(db);
      });
      return result ?? reviewFailure('storage');
    } catch {
      return reviewFailure('storage');
    }
  }

  async function readSession(db: SqliteExecutor, id?: string) {
    const {
      rows: [row],
    } = await db.execute(
      `SELECT ${sessionColumns} FROM review_study_sessions WHERE owner_id = ? AND language_profile_id = ?
       AND ${id === undefined ? "status <> 'ended'" : 'id = ?'}`,
      id === undefined ? owner : [...owner, id],
    );
    return row ? sessionFrom(row) : null;
  }

  async function sourceVersion(db: SqliteExecutor, config: StudyConfig) {
    if (!config.materialId) return null;
    const {
      rows: [row],
    } = await db.execute(
      `SELECT content_version FROM materials WHERE owner_id = ? AND language_profile_id = ?
       AND id = ? AND archived = 0 AND deleted_at IS NULL`,
      [...owner, config.materialId],
    );
    return row ? readerInteger(row, 'content_version') : null;
  }

  function contextQuery(materialId?: string) {
    if (!materialId) return 'NULL';
    return `(SELECT occ.context_snapshot FROM vocabulary_occurrences occ
      JOIN materials mat ON mat.owner_id = occ.owner_id AND mat.id = occ.material_id
      JOIN segments segment ON segment.owner_id = occ.owner_id AND segment.id = occ.segment_id
      WHERE ${reviewOccurrenceMatches} AND segment.deleted_at IS NULL AND occ.material_id = ?
      ORDER BY segment.order_index, occ.start_offset, occ.id LIMIT 1)`;
  }

  function sourceOrderQuery(materialId?: string) {
    if (!materialId) return 'NULL';
    return `(SELECT printf('%010d:%010d:%s', segment.order_index, occ.start_offset, occ.id)
      FROM vocabulary_occurrences occ
      JOIN materials mat ON mat.owner_id = occ.owner_id AND mat.id = occ.material_id
      JOIN segments segment ON segment.owner_id = occ.owner_id AND segment.id = occ.segment_id
      WHERE ${reviewOccurrenceMatches} AND segment.deleted_at IS NULL AND occ.material_id = ?
      ORDER BY segment.order_index, occ.start_offset, occ.id LIMIT 1)`;
  }

  async function candidates(
    db: SqliteExecutor,
    config: StudyConfig,
    virtualReverse = false,
  ) {
    const { clause, params } = studyScope(config);
    const { rows } = await db.execute(
      `SELECT ${cardColumns}, card.created_at, ${sourceOrderQuery(
        config.materialId,
      )} AS source_order
       FROM active_review_cards card ${cardJoin}
       WHERE card.owner_id = ? AND card.language_profile_id = ? ${clause}
       AND (card.direction = ? OR (? = 1 AND card.direction = 'targetToExplanation' AND NOT EXISTS (
         SELECT 1 FROM review_cards reverse WHERE reverse.owner_id = card.owner_id
           AND reverse.sense_id = card.sense_id AND reverse.direction = 'explanationToTarget' AND reverse.deleted_at IS NULL
       )))`,
      [
        ...(config.materialId ? [config.materialId] : []),
        ...owner,
        ...params,
        config.direction,
        Number(virtualReverse),
      ],
    );
    return rows.map(row => ({
      card: mapReviewCard(row),
      createdAt: readerText(row, 'created_at'),
      order: typeof row.source_order === 'string' ? row.source_order : '',
    }));
  }

  async function choose(
    db: SqliteExecutor,
    config: StudyConfig,
    time: Date,
    virtualReverse: boolean,
    forgotten?: Set<string>,
    shuffleSeed?: string,
  ) {
    const list = await candidates(db, config, virtualReverse);
    const {
      rows: [profile],
    } = await db.execute(
      'SELECT daily_review_goal FROM language_profiles WHERE owner_id = ? AND id = ? AND deleted_at IS NULL',
      owner,
    );
    if (!profile) throw new Error('Missing study profile.');
    const dayStart = new Date(time);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(dayStart);
    dayEnd.setDate(dayEnd.getDate() + 1);
    const { rows: daily } = await db.execute(
      `SELECT DISTINCT log.card_id FROM effective_review_logs log
       JOIN review_cards card ON card.owner_id = log.owner_id AND card.id = log.card_id
       JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
       WHERE log.owner_id = ? AND word.language_profile_id = ? AND log.reviewed_at >= ? AND log.reviewed_at < ?`,
      [...owner, dayStart.toISOString(), dayEnd.toISOString()],
    );
    const counted = new Set(daily.map(row => readerText(row, 'card_id')));
    const budget = Math.max(
      0,
      readerInteger(profile, 'daily_review_goal') - counted.size,
    );
    let remaining = budget;
    const timestamp = time.toISOString();
    const group = (card: ReviewCard) =>
      card.direction !== config.direction || card.lastReviewedAt === null
        ? 2
        : card.intervalDays === 0
        ? 0
        : 1;
    const ranks = new Map(
      shuffleSeed
        ? list.map(({ card }) => [
            card.id,
            sha256Hex(encodeUtf8(shuffleSeed + card.id)),
          ])
        : [],
    );
    const picked = list
      .filter(({ card }) => {
        if (forgotten && !forgotten.has(card.id)) return false;
        const fresh = group(card) === 2;
        const due = fresh || card.dueAt <= timestamp;
        if (config.mode === 'scheduled' && !due) return false;
        if (config.filter === 'new') return fresh;
        if (config.filter === 'due') return !fresh && due;
        if (config.filter === 'due_and_new') return due;
        if (config.filter === 'difficult')
          return !fresh && (card.lapses > 0 || group(card) === 0);
        return true;
      })
      .sort((a, b) =>
        config.mode === 'scheduled'
          ? group(a.card) - group(b.card) ||
            (group(a.card) === 2
              ? a.createdAt.localeCompare(b.createdAt)
              : a.card.dueAt.localeCompare(b.card.dueAt)) ||
            a.card.id.localeCompare(b.card.id)
          : (ranks.get(a.card.id) ?? '').localeCompare(
              ranks.get(b.card.id) ?? '',
            ) ||
            a.order.localeCompare(b.order) ||
            a.createdAt.localeCompare(b.createdAt) ||
            a.card.id.localeCompare(b.card.id),
      )
      .filter(({ card }) => {
        if (
          config.mode === 'practice' ||
          (card.direction === config.direction && counted.has(card.id))
        )
          return true;
        if (!remaining) return false;
        remaining--;
        return true;
      })
      .slice(0, config.limit ?? list.length);
    const version = await sourceVersion(db, config);
    const { rows: missing } =
      config.materialId && version
        ? await db.execute(
            `SELECT DISTINCT word.id, word.surface_form FROM vocabulary_occurrences occ
         JOIN vocabulary word ON word.owner_id = occ.owner_id AND word.id = occ.vocabulary_id
         WHERE occ.owner_id = ? AND word.language_profile_id = ? AND occ.material_id = ?
          AND occ.content_version = ? AND occ.deleted_at IS NULL AND word.archived = 0 AND word.deleted_at IS NULL
          AND (SELECT count(*) FROM vocabulary_senses sense WHERE sense.owner_id = occ.owner_id
           AND sense.vocabulary_id = occ.vocabulary_id AND sense.deleted_at IS NULL AND length(trim(sense.meaning)) > 0
           AND (occ.sense_id IS NULL OR sense.id = occ.sense_id)) <> 1`,
            [...owner, config.materialId, version],
          )
        : { rows: [] };
    const entries: StudyPreview['entries'] = config.materialId
      ? [
          ...list
            .sort((a, b) => a.order.localeCompare(b.order))
            .map(({ card }) => ({
              id: card.id,
              vocabularyId: card.vocabularyId,
              term: card.surfaceForm,
              meaning: card.meaning,
            })),
          ...missing.map(row => ({
            id: readerText(row, 'id'),
            vocabularyId: readerText(row, 'id'),
            term: readerText(row, 'surface_form'),
            meaning: null,
          })),
        ]
      : [];
    return {
      picked,
      version,
      preview: {
        eligible: picked.length,
        words:
          new Set(entries.map(entry => entry.vocabularyId)).size ||
          new Set(list.map(({ card }) => card.vocabularyId)).size,
        senses: new Set(list.map(({ card }) => card.senseId)).size,
        missing: missing.length,
        budget,
        entries,
      },
    };
  }

  async function ensureReverse(
    db: SqliteExecutor,
    config: StudyConfig,
    time: string,
  ) {
    const { clause, params } = studyScope(config);
    await db.execute(
      `INSERT OR IGNORE INTO review_cards
        (owner_id, vocabulary_id, sense_id, direction, due_at, created_at, updated_at)
       SELECT card.owner_id, card.vocabulary_id, card.sense_id, 'explanationToTarget', ?, ?, ?
       FROM active_review_cards card WHERE card.owner_id = ? AND card.language_profile_id = ?
         AND card.direction = 'targetToExplanation' ${clause}`,
      [time, time, time, ...owner, ...params],
    );
  }

  async function effectiveEvents(db: SqliteExecutor, id: string) {
    const { rows } = await db.execute(
      `SELECT event.id, event.item_id, event.rating, event.previous_state, event.next_revision,
       event.retry_item_id, item.card_id, item.initial
       FROM review_study_events event
       JOIN review_study_items item ON item.owner_id = event.owner_id AND item.session_id = event.session_id AND item.id = event.item_id
       LEFT JOIN review_study_undo undo ON undo.owner_id = event.owner_id AND undo.event_id = event.id
       WHERE event.owner_id = ? AND event.session_id = ? AND undo.event_id IS NULL
       ORDER BY event.sequence DESC`,
      [ownerId, id],
    );
    return rows;
  }

  async function readState(
    db: SqliteExecutor,
    session: StudySession,
    time: Date,
  ): Promise<StudyState> {
    const currentVersion = await sourceVersion(db, session);
    const scopeFilter = studyScope(session);
    const timestamp = time.toISOString();
    let current: StudyState['current'] = null;
    let waitingUntil: string | null = null;
    let waitingCount = 0;
    const rows = (
      await db.execute(
        `SELECT item.id, item.card_id, item.state, item.initial, item.available_at
       FROM review_study_items item WHERE item.owner_id = ? AND item.session_id = ?
       ORDER BY CASE WHEN item.available_at IS NULL THEN 1 ELSE 0 END, item.sort_order`,
        [ownerId, session.id],
      )
    ).rows;
    if (session.status !== 'ended') {
      const { rows: eligible } =
        currentVersion === session.contentVersion
          ? await db.execute(
              `SELECT DISTINCT card.id, card.due_at, card.last_reviewed_at
           FROM active_review_cards card JOIN review_study_items item
            ON item.owner_id = card.owner_id AND item.card_id = card.id
           WHERE card.owner_id = ? AND card.language_profile_id = ? AND item.session_id = ?
             AND item.state = 'ready' ${scopeFilter.clause}`,
              [...owner, session.id, ...scopeFilter.params],
            )
          : { rows: [] };
      const byId = new Map(
        eligible.map(card => [readerText(card, 'id'), card]),
      );
      const skipped: string[] = [];
      let currentItem: SqliteRow | undefined;
      for (const item of rows) {
        if (item.state !== 'ready') continue;
        const card = byId.get(readerText(item, 'card_id'));
        if (
          !card ||
          (session.mode === 'scheduled' &&
            card.last_reviewed_at !== null &&
            readerText(card, 'due_at') > timestamp &&
            item.initial === 1)
        ) {
          skipped.push(readerText(item, 'id'));
          item.state = 'skipped';
          continue;
        }
        const due =
          typeof item.available_at === 'string' ? item.available_at : null;
        if (due && due > timestamp) {
          waitingCount++;
          if (!waitingUntil || due < waitingUntil) waitingUntil = due;
          continue;
        }
        // A waiting retry can mature while another card is visible. Keep the visible
        // attempt stable until it is rated, suspended, or removed from the source.
        if (item.id === session.currentItemId || currentItem === undefined)
          currentItem = item;
      }
      for (let index = 0; index < skipped.length; index += 100) {
        const batch = skipped.slice(index, index + 100);
        await db.execute(
          `UPDATE review_study_items SET state = 'skipped'
           WHERE owner_id = ? AND session_id = ? AND id IN (${batch
             .map(() => '?')
             .join(', ')})`,
          [ownerId, session.id, ...batch],
        );
      }
      if (currentItem) {
        const {
          rows: [row],
        } = await db.execute(
          `SELECT ${cardColumns}, ${contextQuery(session.materialId)} AS context
           FROM active_review_cards card ${cardJoin}
           WHERE card.owner_id = ? AND card.language_profile_id = ? AND card.id = ?`,
          [
            ...(session.materialId ? [session.materialId] : []),
            ...owner,
            readerText(currentItem, 'card_id'),
          ],
        );
        const card = mapReviewCard(row);
        current = {
          id: readerText(currentItem, 'id'),
          card,
          context: typeof row.context === 'string' ? row.context : null,
          requeued: currentItem.initial === 0,
          intervalPreviews:
            session.mode === 'scheduled'
              ? await previewReviewIntervals(db, ownerId, card, engine, time)
              : null,
        };
      }
    }
    const currentItemId = current?.id ?? null;
    if (currentItemId !== session.currentItemId) {
      await db.execute(
        'UPDATE review_study_sessions SET current_item_id = ? WHERE owner_id = ? AND id = ?',
        [currentItemId, ownerId, session.id],
      );
    }
    const events = await effectiveEvents(db, session.id);
    const ratings = { again: 0, hard: 0, good: 0, easy: 0 };
    const latest = new Map<string, unknown>();
    for (const event of events) {
      const rating = reviewRatings.find(value => value === event.rating);
      if (rating) ratings[rating]++;
      const id = readerText(event, 'card_id');
      if (!latest.has(id)) latest.set(id, rating);
    }
    return {
      session: { ...session, currentItemId },
      current,
      waitingUntil,
      waitingCount,
      totals: rows.filter(item => item.initial === 1).length,
      skipped: rows.filter(
        item =>
          item.initial === 1 &&
          item.state === 'skipped' &&
          !latest.has(readerText(item, 'card_id')),
      ).length,
      reviewed: latest.size,
      ratings,
      forgotten: [...latest.values()].filter(rating => rating === 'again')
        .length,
      undoAvailable: session.status !== 'ended' && events.length > 0,
    };
  }

  return {
    wordSchedule: vocabularyId =>
      transact(async db => {
        const { rows } = await db.execute(
          `SELECT card.direction, count(*) AS total, coalesce(sum(card.suspended), 0) AS suspended,
         min(CASE WHEN card.suspended = 0 AND word.archived = 0 THEN card.due_at END) AS next_due
         FROM review_cards card JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
         WHERE card.owner_id = ? AND word.language_profile_id = ? AND card.vocabulary_id = ?
           AND word.deleted_at IS NULL AND card.deleted_at IS NULL GROUP BY card.direction`,
          [...owner, vocabularyId],
        );
        return right(
          (['targetToExplanation', 'explanationToTarget'] as const).map(
            direction => {
              const row = rows.find(item => item.direction === direction);
              if (!row)
                return { direction, active: 0, suspended: 0, nextDue: null };
              const suspended = readerInteger(row, 'suspended');
              return {
                direction,
                active: readerInteger(row, 'total') - suspended,
                suspended,
                nextDue: typeof row.next_due === 'string' ? row.next_due : null,
              };
            },
          ),
        );
      }),
    suspendWord: (vocabularyId, direction, suspended) =>
      transact(async db => {
        await db.execute(
          `UPDATE review_cards SET suspended = ?, revision = revision + 1, updated_at = ?
         WHERE owner_id = ? AND vocabulary_id = ? AND direction = ? AND deleted_at IS NULL AND suspended <> ?
         AND EXISTS (SELECT 1 FROM vocabulary word WHERE word.owner_id = review_cards.owner_id
          AND word.id = review_cards.vocabulary_id AND word.language_profile_id = ? AND word.deleted_at IS NULL AND word.archived = 0)`,
          [
            Number(suspended),
            now().toISOString(),
            ownerId,
            vocabularyId,
            direction,
            Number(suspended),
            languageProfileId,
          ],
        );
        return right(undefined);
      }),
    preview: config =>
      transact(async db =>
        eligibleConfig(config)
          ? right(
              (
                await choose(
                  db,
                  config,
                  now(),
                  config.direction === 'explanationToTarget',
                )
              ).preview,
            )
          : reviewFailure('validation'),
      ),
    current: () =>
      transact(async db => {
        const session = await readSession(db);
        return right(session ? await readState(db, session, now()) : null);
      }),
    start: (config, againFrom) =>
      transact(async db => {
        if (!eligibleConfig(config)) return reviewFailure('validation');
        if (await readSession(db)) return reviewFailure('conflict');
        const time = now();
        const timestamp = time.toISOString();
        let forgotten: Set<string> | undefined;
        if (againFrom) {
          const previous = await readSession(db, againFrom);
          if (
            previous?.status !== 'ended' ||
            previous.materialId !== config.materialId ||
            previous.tag !== config.tag ||
            previous.vocabularyId !== config.vocabularyId ||
            previous.senseId !== config.senseId ||
            previous.deckId !== config.deckId ||
            previous.direction !== config.direction ||
            config.mode !== 'practice'
          ) {
            return reviewFailure('validation');
          }
          const latest = new Map<string, unknown>();
          for (const event of await effectiveEvents(db, againFrom)) {
            const id = readerText(event, 'card_id');
            if (!latest.has(id)) latest.set(id, event.rating);
          }
          forgotten = new Set(
            [...latest]
              .filter(([, rating]) => rating === 'again')
              .map(([id]) => id),
          );
        }
        // Material scope is carried unchanged into the persisted queue and checked again on rating.
        if (config.materialId && (await sourceVersion(db, config)) === null)
          return reviewFailure('notFound');
        if (config.direction === 'explanationToTarget')
          await ensureReverse(db, config, timestamp);
        const entropy =
          config.shuffle && config.mode === 'practice'
            ? (await db.execute('SELECT lower(hex(randomblob(8))) AS seed'))
                .rows[0]
            : undefined;
        const shuffleSeed = entropy ? readerText(entropy, 'seed') : undefined;
        const { picked, version } = await choose(
          db,
          config,
          time,
          false,
          forgotten,
          shuffleSeed,
        );
        if (!picked.length) return reviewFailure('notFound');
        const {
          rows: [row],
        } = await db.execute(
          `INSERT INTO review_study_sessions (owner_id, language_profile_id, material_id, content_version, tag, vocabulary_id, sense_id, deck_id,
         mode, reveal, direction, filter, card_limit, status, started_at, shuffle_seed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?) RETURNING ${sessionColumns}`,
          [
            ...owner,
            config.materialId ?? null,
            version,
            config.tag ?? null,
            config.vocabularyId ?? null,
            config.senseId ?? null,
            config.deckId ?? null,
            config.mode,
            config.reveal,
            config.direction,
            config.filter,
            config.limit,
            timestamp,
            shuffleSeed ?? null,
          ],
        );
        const session = sessionFrom(row);
        for (const [index, { card }] of picked.entries()) {
          await db.execute(
            'INSERT INTO review_study_items (owner_id, session_id, card_id, sort_order, initial) VALUES (?, ?, ?, ?, 1)',
            [ownerId, session.id, card.id, index],
          );
        }
        return right(await readState(db, session, time));
      }),
    resume: id =>
      transact(async db => {
        const session = await readSession(db, id);
        if (!session || session.status === 'ended')
          return reviewFailure('notFound');
        await db.execute(
          "UPDATE review_study_sessions SET status = 'active' WHERE owner_id = ? AND id = ?",
          [ownerId, id],
        );
        return right(
          await readState(db, { ...session, status: 'active' }, now()),
        );
      }),
    pause: id =>
      transact(async db => {
        const session = await readSession(db, id);
        if (!session || session.status === 'ended')
          return reviewFailure('notFound');
        await db.execute(
          "UPDATE review_study_sessions SET status = 'paused' WHERE owner_id = ? AND id = ?",
          [ownerId, id],
        );
        return right(undefined);
      }),
    end: id =>
      transact(async db => {
        const session = await readSession(db, id);
        if (!session) return reviewFailure('notFound');
        const time = now();
        await db.execute(
          "UPDATE review_study_sessions SET status = 'ended', ended_at = ? WHERE owner_id = ? AND id = ? AND status <> 'ended'",
          [time.toISOString(), ownerId, id],
        );
        return right(
          await readState(db, { ...session, status: 'ended' }, time),
        );
      }),
    rate: (id, attemptId, revision, rating, revealed) =>
      transact(async db => {
        const session = await readSession(db, id);
        if (session?.status !== 'active') return reviewFailure('conflict');
        if (
          !reviewRatings.includes(rating) ||
          (session.reveal === 'verified' && !revealed)
        ) {
          return reviewFailure('validation');
        }
        const time = now();
        const timestamp = time.toISOString();
        const {
          rows: [duplicate],
        } = await db.execute(
          'SELECT id FROM review_study_events WHERE owner_id = ? AND session_id = ? AND item_id = ?',
          [ownerId, id, attemptId],
        );
        if (duplicate) return right(await readState(db, session, time));
        const state = await readState(db, session, time);
        if (
          state.current?.id !== attemptId ||
          state.current.card.revision !== revision
        )
          return reviewFailure('conflict');
        const card = state.current.card;
        let logId: string | null = null;
        let retryId: string | null = null;
        let nextRevision: number | null = null;
        let previousState: string | null = null;
        if (session.mode === 'scheduled') {
          if (card.lastReviewedAt && timestamp < card.lastReviewedAt)
            return reviewFailure('clock');
          // The existing card writer joins this transaction. A failure here must also roll back the queue.
          const scopedDb: SqliteDatabase = {
            execute: (sql, params) => db.execute(sql, params),
            transaction: work => work(db),
          };
          const {
            rows: [memory],
          } = await db.execute(
            'SELECT scheduler_state FROM review_cards WHERE owner_id = ? AND id = ?',
            [ownerId, card.id],
          );
          previousState = snapshot(card, memory?.scheduler_state);
          const saved = await createSqliteReviewRepository(
            scopedDb,
            scope,
            () => time,
            engine,
          ).rate({
            cardId: card.id,
            revision,
            rating,
            actionId: attemptId,
          });
          if (saved.kind === 'left')
            throw new Error('Unable to save scheduled rating.');
          logId = saved.value.log.id;
          nextRevision = saved.value.card.revision;
          if (
            saved.value.card.intervalDays === 0 &&
            saved.value.card.dueAt > timestamp
          ) {
            const {
              rows: [retry],
            } = await db.execute(
              `INSERT INTO review_study_items (owner_id, session_id, card_id, sort_order, available_at, initial)
             SELECT ?, ?, ?, coalesce(max(sort_order), 0) + 1, ?, 0
             FROM review_study_items WHERE owner_id = ? AND session_id = ? RETURNING id`,
              [ownerId, id, card.id, saved.value.card.dueAt, ownerId, id],
            );
            retryId = readerText(retry, 'id');
          }
        }
        await db.execute(
          `INSERT INTO review_study_events (owner_id, session_id, item_id, log_id, retry_item_id, rating,
          revealed, recorded_at, previous_state, next_revision, sequence)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce(max(sequence), 0) + 1
         FROM review_study_events WHERE owner_id = ? AND session_id = ?`,
          [
            ownerId,
            id,
            attemptId,
            logId,
            retryId,
            rating,
            Number(revealed),
            timestamp,
            previousState,
            nextRevision,
            ownerId,
            id,
          ],
        );
        await db.execute(
          "UPDATE review_study_items SET state = 'rated' WHERE owner_id = ? AND session_id = ? AND id = ?",
          [ownerId, id, attemptId],
        );
        return right(await readState(db, session, time));
      }),
    undo: id =>
      transact(async db => {
        const session = await readSession(db, id);
        if (!session || session.status === 'ended')
          return reviewFailure('conflict');
        const [event] = await effectiveEvents(db, id);
        if (!event) return reviewFailure('notFound');
        const time = now();
        const timestamp = time.toISOString();
        const cardId = readerText(event, 'card_id');
        if (session.mode === 'scheduled') {
          const value: unknown = JSON.parse(
            readerText(event, 'previous_state'),
          );
          if (!value || typeof value !== 'object')
            throw new Error('Missing scheduler snapshot.');
          const previous = value as SqliteRow;
          const { rows } = await db.execute(
            `UPDATE review_cards SET due_at = ?, interval_days = ?, repetitions = ?, lapses = ?, last_reviewed_at = ?, scheduler_state = ?,
            revision = revision + 1, updated_at = ? WHERE owner_id = ? AND id = ? AND revision = ? RETURNING id`,
            [
              readerText(previous, 'due_at'),
              readerInteger(previous, 'interval_days'),
              readerInteger(previous, 'repetitions'),
              readerInteger(previous, 'lapses'),
              previous.last_reviewed_at === null
                ? null
                : readerText(previous, 'last_reviewed_at'),
              previous.scheduler_state === null
                ? null
                : readerText(previous, 'scheduler_state'),
              timestamp,
              ownerId,
              cardId,
              readerInteger(event, 'next_revision'),
            ],
          );
          if (!rows.length) return reviewFailure('conflict');
        }
        if (typeof event.retry_item_id === 'string') {
          await db.execute(
            "UPDATE review_study_items SET state = 'skipped' WHERE owner_id = ? AND session_id = ? AND id = ?",
            [ownerId, id, event.retry_item_id],
          );
        }
        await db.execute(
          'INSERT INTO review_study_undo (owner_id, session_id, event_id, created_at) VALUES (?, ?, ?, ?)',
          [ownerId, id, readerText(event, 'id'), timestamp],
        );
        // The original event and attempt stay immutable; the next rating gets a fresh idempotency key.
        const {
          rows: [restored],
        } = await db.execute(
          `INSERT INTO review_study_items (owner_id, session_id, card_id, sort_order, initial)
         SELECT ?, ?, ?, coalesce(min(sort_order), 0) - 1, 0 FROM review_study_items WHERE owner_id = ? AND session_id = ? RETURNING id`,
          [ownerId, id, cardId, ownerId, id],
        );
        await db.execute(
          'UPDATE review_study_sessions SET current_item_id = ? WHERE owner_id = ? AND id = ?',
          [readerText(restored, 'id'), ownerId, id],
        );
        return right(
          await readState(
            db,
            { ...session, currentItemId: readerText(restored, 'id') },
            time,
          ),
        );
      }),
  };
}
