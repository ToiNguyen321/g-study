import type { SqliteDatabase } from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import { optionalText } from '@/data/mappers/vocabulary/vocabulary-mapper';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { ReadingWidgetSnapshot } from '@/domain/entities/widget/study-widget';
import type {
  WidgetActiveCardInput,
  WidgetReviewLogInput,
} from '@/domain/use-cases/widget/study-widget';

export type WidgetSourceData = {
  dailyReviewGoal: number;
  cards: WidgetActiveCardInput[];
  reviewLogs: WidgetReviewLogInput[];
  reading: ReadingWidgetSnapshot | null;
};

/** Reads committed SQLite state for Study Widget projections using the same active card/progress rules. */
export async function readStudyWidgetSourceData(
  database: SqliteDatabase,
  scope: MaterialScope,
): Promise<WidgetSourceData | null> {
  const { ownerId, languageProfileId } = scope;
  const {
    rows: [profile],
  } = await database.execute(
    `SELECT daily_review_goal FROM language_profiles
     WHERE owner_id = ? AND id = ? AND deleted_at IS NULL`,
    [ownerId, languageProfileId],
  );
  if (!profile) return null;
  const dailyReviewGoal = readerInteger(profile, 'daily_review_goal');

  const { rows: cardRows } = await database.execute(
    `SELECT card.id, card.vocabulary_id, card.sense_id, card.direction, card.due_at,
            word.surface_form, word.phonetic, word.part_of_speech,
            sense.meaning, sense.example
     FROM active_review_cards card
     JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
     JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id
       AND sense.vocabulary_id = card.vocabulary_id AND sense.id = card.sense_id
     WHERE card.owner_id = ? AND card.language_profile_id = ?
       AND length(trim(sense.meaning)) > 0`,
    [ownerId, languageProfileId],
  );

  const cards: WidgetActiveCardInput[] = cardRows.map(row => ({
    id: readerText(row, 'id'),
    vocabularyId: readerText(row, 'vocabulary_id'),
    senseId: readerText(row, 'sense_id'),
    direction:
      row.direction === 'explanationToTarget'
        ? 'explanationToTarget'
        : 'targetToExplanation',
    dueAt: readerText(row, 'due_at'),
    term: readerText(row, 'surface_form'),
    phonetic: optionalText(row, 'phonetic'),
    partOfSpeech: optionalText(row, 'part_of_speech'),
    meaning: readerText(row, 'meaning'),
    example: optionalText(row, 'example'),
  }));

  const { rows: logRows } = await database.execute(
    `SELECT log.card_id, log.reviewed_at
     FROM effective_review_logs log
     JOIN active_review_cards card ON card.owner_id = log.owner_id AND card.id = log.card_id
     WHERE card.owner_id = ? AND card.language_profile_id = ?`,
    [ownerId, languageProfileId],
  );
  const reviewLogs: WidgetReviewLogInput[] = logRows.map(row => ({
    cardId: readerText(row, 'card_id'),
    reviewedAt: readerText(row, 'reviewed_at'),
  }));

  const {
    rows: [materialRow],
  } = await database.execute(
    `SELECT m.id AS material_id, m.title AS material_title, m.content_version,
            COALESCE(rp.segment_id, first_seg.id) AS segment_id,
            COALESCE(prog_seg.order_index, first_seg.order_index) AS order_index,
            COALESCE(prog_seg.text, first_seg.text) AS segment_text,
            (SELECT count(*) FROM segments seg
             WHERE seg.owner_id = m.owner_id AND seg.material_id = m.id
               AND seg.content_version = m.content_version AND seg.deleted_at IS NULL) AS total_sentences
     FROM materials m
     JOIN segments first_seg ON first_seg.owner_id = m.owner_id AND first_seg.material_id = m.id
       AND first_seg.content_version = m.content_version AND first_seg.order_index = 0
       AND first_seg.deleted_at IS NULL
     LEFT JOIN reading_progress rp ON rp.owner_id = m.owner_id AND rp.material_id = m.id
       AND rp.content_version = m.content_version AND rp.deleted_at IS NULL
     LEFT JOIN segments prog_seg ON prog_seg.owner_id = rp.owner_id AND prog_seg.material_id = rp.material_id
       AND prog_seg.content_version = rp.content_version AND prog_seg.id = rp.segment_id
       AND prog_seg.deleted_at IS NULL
     WHERE m.owner_id = ? AND m.language_profile_id = ? AND m.archived = 0 AND m.deleted_at IS NULL
     ORDER BY COALESCE(rp.updated_at, m.updated_at) DESC, m.id DESC LIMIT 1`,
    [ownerId, languageProfileId],
  );

  let reading: ReadingWidgetSnapshot | null = null;
  if (materialRow && optionalText(materialRow, 'segment_id')) {
    reading = {
      materialId: readerText(materialRow, 'material_id'),
      contentVersion: readerInteger(materialRow, 'content_version'),
      segmentId: readerText(materialRow, 'segment_id'),
      title: readerText(materialRow, 'material_title'),
      segmentIndex: readerInteger(materialRow, 'order_index'),
      totalSegments: readerInteger(materialRow, 'total_sentences'),
      textPreview: optionalText(materialRow, 'segment_text'),
    };
  }

  return { dailyReviewGoal, cards, reviewLogs, reading };
}
