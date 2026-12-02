const uuid = `lower(
  hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' ||
  substr('89ab', 1 + abs(random() % 4), 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
)`;

const localRecord = `
  id TEXT NOT NULL PRIMARY KEY DEFAULT (${uuid}),
  owner_id TEXT NOT NULL REFERENCES local_profiles (id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
`;

/** Adds SRS review logs and idempotent practice mistake records. */
export const reviewMistakesMigration = [
  `CREATE UNIQUE INDEX review_card_owner_id ON review_cards (owner_id, id)`,
  `CREATE UNIQUE INDEX assessment_owner_id ON assessments (owner_id, id)`,
  `CREATE TABLE review_logs (
    id TEXT NOT NULL PRIMARY KEY DEFAULT (${uuid}),
    owner_id TEXT NOT NULL REFERENCES local_profiles (id),
    card_id TEXT NOT NULL,
    action_id TEXT NOT NULL CHECK (length(action_id) > 0),
    rating TEXT NOT NULL CHECK (rating IN ('again', 'hard', 'good', 'easy')),
    reviewed_at TEXT NOT NULL,
    previous_due_at TEXT NOT NULL,
    next_due_at TEXT NOT NULL,
    interval_days INTEGER NOT NULL CHECK (interval_days >= 0),
    created_at TEXT NOT NULL,
    UNIQUE (owner_id, action_id),
    FOREIGN KEY (owner_id, card_id) REFERENCES review_cards (owner_id, id)
  ) STRICT`,
  `CREATE INDEX review_log_card
    ON review_logs (owner_id, card_id, reviewed_at DESC, id DESC)`,
  `CREATE TABLE mistakes (
    ${localRecord},
    language_profile_id TEXT NOT NULL,
    attempt_id TEXT NOT NULL,
    assessment_id TEXT NOT NULL,
    error_index INTEGER NOT NULL CHECK (error_index >= 0),
    practice_type TEXT NOT NULL CHECK (practice_type IN ('translation', 'dictation', 'speaking')),
    material_id TEXT NOT NULL,
    segment_id TEXT,
    content_version INTEGER NOT NULL CHECK (content_version >= 1),
    type TEXT NOT NULL CHECK (type IN (
      'grammar', 'vocabulary', 'translation', 'spelling',
      'listening', 'pronunciation', 'fluency', 'other'
    )),
    original TEXT NOT NULL,
    correction TEXT NOT NULL,
    explanation TEXT NOT NULL,
    reference_text TEXT NOT NULL CHECK (length(reference_text) > 0),
    user_answer TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
    FOREIGN KEY (owner_id, language_profile_id) REFERENCES language_profiles (owner_id, id),
    FOREIGN KEY (owner_id, attempt_id) REFERENCES practice_attempts (owner_id, id),
    FOREIGN KEY (owner_id, assessment_id) REFERENCES assessments (owner_id, id),
    FOREIGN KEY (owner_id, material_id) REFERENCES materials (owner_id, id)
  ) STRICT`,
  `CREATE UNIQUE INDEX mistake_assessment_item
    ON mistakes (owner_id, assessment_id, error_index)
    WHERE deleted_at IS NULL`,
  `CREATE INDEX mistake_status_created
    ON mistakes (owner_id, language_profile_id, status, created_at DESC, id DESC)
    WHERE deleted_at IS NULL`,
] as const;
