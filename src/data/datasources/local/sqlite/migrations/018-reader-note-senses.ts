const uuid = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

/** Promotes legacy Reader-only notes to their first reviewable sense and card. */
export const readerNoteSensesMigration = [
  `INSERT INTO vocabulary_senses
    (id, owner_id, created_at, updated_at, revision, vocabulary_id, explanation_language,
     meaning, normalized_meaning, definition, example, example_translation)
   SELECT ${uuid}, word.owner_id, word.updated_at, word.updated_at, 1, word.id,
     profile.explanation_language, trim(word.personal_note), trim(word.personal_note), '',
     COALESCE((
       SELECT occurrence.context_snapshot FROM vocabulary_occurrences occurrence
       WHERE occurrence.owner_id = word.owner_id AND occurrence.vocabulary_id = word.id
         AND occurrence.sense_id IS NULL AND occurrence.deleted_at IS NULL
       ORDER BY occurrence.created_at DESC, occurrence.id LIMIT 1
     ), ''), ''
   FROM vocabulary word
   JOIN language_profiles profile ON profile.owner_id = word.owner_id
     AND profile.id = word.language_profile_id AND profile.deleted_at IS NULL
   WHERE word.deleted_at IS NULL AND length(trim(word.personal_note)) > 0
     AND EXISTS (
       SELECT 1 FROM vocabulary_occurrences occurrence
       WHERE occurrence.owner_id = word.owner_id AND occurrence.vocabulary_id = word.id
         AND occurrence.sense_id IS NULL AND occurrence.deleted_at IS NULL
     )
     AND NOT EXISTS (
       SELECT 1 FROM vocabulary_senses sense
       WHERE sense.owner_id = word.owner_id AND sense.vocabulary_id = word.id
         AND sense.deleted_at IS NULL
     )`,
  `UPDATE vocabulary_occurrences
   SET sense_id = (
     SELECT sense.id FROM vocabulary_senses sense
     WHERE sense.owner_id = vocabulary_occurrences.owner_id
       AND sense.vocabulary_id = vocabulary_occurrences.vocabulary_id
       AND sense.meaning = (
         SELECT trim(word.personal_note) FROM vocabulary word
         WHERE word.owner_id = vocabulary_occurrences.owner_id
           AND word.id = vocabulary_occurrences.vocabulary_id
       )
       AND sense.deleted_at IS NULL
     ORDER BY sense.created_at, sense.id LIMIT 1
   ), updated_at = (
     SELECT word.updated_at FROM vocabulary word
     WHERE word.owner_id = vocabulary_occurrences.owner_id
       AND word.id = vocabulary_occurrences.vocabulary_id
   ), revision = revision + 1
   WHERE sense_id IS NULL AND deleted_at IS NULL AND EXISTS (
     SELECT 1 FROM vocabulary_senses sense
     WHERE sense.owner_id = vocabulary_occurrences.owner_id
       AND sense.vocabulary_id = vocabulary_occurrences.vocabulary_id
       AND sense.meaning = (
         SELECT trim(word.personal_note) FROM vocabulary word
         WHERE word.owner_id = vocabulary_occurrences.owner_id
           AND word.id = vocabulary_occurrences.vocabulary_id
       )
       AND sense.deleted_at IS NULL
   ) AND EXISTS (
     SELECT 1 FROM vocabulary word WHERE word.owner_id = vocabulary_occurrences.owner_id
       AND word.id = vocabulary_occurrences.vocabulary_id AND length(trim(word.personal_note)) > 0
   )`,
  `INSERT INTO review_cards
    (owner_id, vocabulary_id, sense_id, direction, due_at, created_at, updated_at)
   SELECT sense.owner_id, sense.vocabulary_id, sense.id, 'targetToExplanation',
     strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), sense.created_at, sense.updated_at
   FROM vocabulary_senses sense
   JOIN vocabulary word ON word.owner_id = sense.owner_id AND word.id = sense.vocabulary_id
   WHERE sense.deleted_at IS NULL AND length(trim(sense.meaning)) > 0
     AND length(trim(sense.meaning)) = length(trim(word.personal_note))
     AND sense.meaning = trim(word.personal_note)
     AND EXISTS (
       SELECT 1 FROM vocabulary_occurrences occurrence
       WHERE occurrence.owner_id = word.owner_id AND occurrence.vocabulary_id = word.id
         AND occurrence.sense_id = sense.id AND occurrence.deleted_at IS NULL
     )
     AND NOT EXISTS (
       SELECT 1 FROM review_cards card WHERE card.owner_id = sense.owner_id
         AND card.sense_id = sense.id AND card.direction = 'targetToExplanation'
         AND card.deleted_at IS NULL
     )`,
] as const;
