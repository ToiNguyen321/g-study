const localRecord = `
  id TEXT NOT NULL PRIMARY KEY DEFAULT (lower(
    hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
    substr(hex(randomblob(2)), 2) || '-' ||
    substr('89ab', 1 + abs(random() % 4), 1) ||
    substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
  )),
  owner_id TEXT NOT NULL REFERENCES local_profiles (id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
`;

export const vocabularyMigration = [
  `CREATE TABLE vocabulary (
    ${localRecord},
    language_profile_id TEXT NOT NULL,
    surface_form TEXT NOT NULL CHECK (length(surface_form) > 0),
    normalized_form TEXT NOT NULL CHECK (length(normalized_form) > 0),
    type TEXT NOT NULL CHECK (type IN ('word', 'phrase', 'idiom')),
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'learning', 'familiar', 'mastered')),
    archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
    lemma TEXT,
    phonetic TEXT,
    part_of_speech TEXT,
    personal_note TEXT NOT NULL DEFAULT '',
    UNIQUE (owner_id, id),
    FOREIGN KEY (owner_id, language_profile_id) REFERENCES language_profiles (owner_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX vocabulary_identity
    ON vocabulary (owner_id, language_profile_id, normalized_form, type)
    WHERE deleted_at IS NULL`,
  `CREATE INDEX vocabulary_list
    ON vocabulary (owner_id, language_profile_id, archived, updated_at DESC, id)
    WHERE deleted_at IS NULL`,
  `CREATE TABLE vocabulary_senses (
    ${localRecord},
    vocabulary_id TEXT NOT NULL,
    explanation_language TEXT NOT NULL,
    meaning TEXT NOT NULL CHECK (length(meaning) > 0),
    normalized_meaning TEXT NOT NULL CHECK (length(normalized_meaning) > 0),
    definition TEXT NOT NULL DEFAULT '',
    example TEXT NOT NULL DEFAULT '',
    example_translation TEXT NOT NULL DEFAULT '',
    UNIQUE (owner_id, vocabulary_id, id),
    FOREIGN KEY (owner_id, vocabulary_id) REFERENCES vocabulary (owner_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX vocabulary_sense_identity
    ON vocabulary_senses (owner_id, vocabulary_id, explanation_language, normalized_meaning)
    WHERE deleted_at IS NULL`,
  `CREATE TABLE vocabulary_occurrences (
    ${localRecord},
    vocabulary_id TEXT NOT NULL,
    sense_id TEXT,
    material_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    content_version INTEGER NOT NULL CHECK (content_version >= 1),
    start_offset INTEGER NOT NULL CHECK (start_offset >= 0),
    end_offset INTEGER NOT NULL CHECK (end_offset > start_offset),
    selected_text TEXT NOT NULL CHECK (length(selected_text) > 0),
    context_snapshot TEXT NOT NULL,
    FOREIGN KEY (owner_id, vocabulary_id) REFERENCES vocabulary (owner_id, id),
    FOREIGN KEY (owner_id, vocabulary_id, sense_id) REFERENCES vocabulary_senses (owner_id, vocabulary_id, id),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX vocabulary_occurrence_identity
    ON vocabulary_occurrences (owner_id, vocabulary_id, segment_id, start_offset, end_offset)
    WHERE deleted_at IS NULL`,
  `CREATE INDEX vocabulary_occurrence_source
    ON vocabulary_occurrences (owner_id, material_id, content_version, segment_id)
    WHERE deleted_at IS NULL`,
  `CREATE TABLE review_cards (
    ${localRecord},
    vocabulary_id TEXT NOT NULL,
    sense_id TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('targetToExplanation', 'explanationToTarget')),
    due_at TEXT NOT NULL,
    interval_days INTEGER NOT NULL DEFAULT 0 CHECK (interval_days >= 0),
    repetitions INTEGER NOT NULL DEFAULT 0 CHECK (repetitions >= 0),
    lapses INTEGER NOT NULL DEFAULT 0 CHECK (lapses >= 0),
    last_reviewed_at TEXT,
    FOREIGN KEY (owner_id, vocabulary_id, sense_id) REFERENCES vocabulary_senses (owner_id, vocabulary_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX review_card_identity
    ON review_cards (owner_id, sense_id, direction)
    WHERE deleted_at IS NULL`,
  `CREATE INDEX review_card_due
    ON review_cards (owner_id, due_at, id)
    WHERE deleted_at IS NULL`,
  `CREATE VIEW active_review_cards AS
    SELECT card.id, card.owner_id, card.vocabulary_id, card.sense_id, card.direction, card.due_at,
      card.interval_days, card.repetitions, card.lapses, card.last_reviewed_at, card.revision,
      word.language_profile_id
      FROM review_cards card
      JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
      JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id
        AND sense.vocabulary_id = card.vocabulary_id AND sense.id = card.sense_id
      WHERE card.deleted_at IS NULL AND word.deleted_at IS NULL AND word.archived = 0
        AND sense.deleted_at IS NULL`,
] as const;
