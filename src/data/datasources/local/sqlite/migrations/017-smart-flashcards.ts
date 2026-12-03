const uuid = `lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-a' || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))`;

export const smartFlashcardsMigration = [
  `ALTER TABLE review_cards ADD COLUMN suspended INTEGER NOT NULL DEFAULT 0 CHECK (suspended IN (0, 1))`,
  `ALTER TABLE review_cards ADD COLUMN scheduler_state TEXT CHECK (scheduler_state IS NULL OR json_valid(scheduler_state))`,
  'DROP VIEW active_review_cards',
  `CREATE VIEW active_review_cards AS
   SELECT card.id, card.owner_id, card.vocabulary_id, card.sense_id, card.direction, card.due_at,
     card.interval_days, card.repetitions, card.lapses, card.last_reviewed_at, card.revision,
     word.language_profile_id, card.created_at, card.scheduler_state
   FROM review_cards card
   JOIN vocabulary word ON word.owner_id = card.owner_id AND word.id = card.vocabulary_id
   JOIN vocabulary_senses sense ON sense.owner_id = card.owner_id
     AND sense.vocabulary_id = card.vocabulary_id AND sense.id = card.sense_id
   WHERE card.deleted_at IS NULL AND card.suspended = 0 AND word.deleted_at IS NULL AND word.archived = 0
     AND sense.deleted_at IS NULL AND length(trim(sense.meaning)) > 0`,
  `CREATE TABLE review_study_sessions (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuid}),
    owner_id TEXT NOT NULL,
    language_profile_id TEXT NOT NULL,
    material_id TEXT,
    content_version INTEGER,
    tag TEXT,
    vocabulary_id TEXT,
    sense_id TEXT,
    mode TEXT NOT NULL CHECK (mode IN ('scheduled','practice')),
    reveal TEXT NOT NULL CHECK (reveal IN ('quick','verified')),
    direction TEXT NOT NULL CHECK (direction IN ('targetToExplanation','explanationToTarget')),
    filter TEXT NOT NULL CHECK (filter IN ('all','due','new','difficult','due_and_new')),
    card_limit INTEGER CHECK (card_limit IS NULL OR card_limit BETWEEN 1 AND 100),
    status TEXT NOT NULL CHECK (status IN ('active','paused','ended')),
    started_at TEXT NOT NULL,
    ended_at TEXT,
    current_item_id TEXT,
    shuffle_seed TEXT,
    UNIQUE (owner_id, id),
    FOREIGN KEY (owner_id, language_profile_id) REFERENCES language_profiles(owner_id, id),
    FOREIGN KEY (owner_id, material_id) REFERENCES materials(owner_id, id),
    FOREIGN KEY (owner_id, vocabulary_id) REFERENCES vocabulary(owner_id, id),
    FOREIGN KEY (owner_id, vocabulary_id, sense_id) REFERENCES vocabulary_senses(owner_id, vocabulary_id, id),
    CHECK (vocabulary_id IS NULL OR (material_id IS NULL AND tag IS NULL)),
    CHECK (sense_id IS NULL OR vocabulary_id IS NOT NULL),
    CHECK ((material_id IS NULL AND content_version IS NULL) OR (material_id IS NOT NULL AND content_version > 0 AND tag IS NULL))
  ) STRICT`,
  `CREATE UNIQUE INDEX review_study_open ON review_study_sessions (owner_id, language_profile_id) WHERE status <> 'ended'`,
  `CREATE TABLE review_study_items (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuid}),
    owner_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    card_id TEXT NOT NULL,
    sort_order INTEGER NOT NULL,
    available_at TEXT,
    state TEXT NOT NULL DEFAULT 'ready' CHECK (state IN ('ready','rated','skipped')),
    initial INTEGER NOT NULL CHECK (initial IN (0,1)),
    UNIQUE (owner_id, session_id, id),
    FOREIGN KEY (owner_id, session_id) REFERENCES review_study_sessions(owner_id, id),
    FOREIGN KEY (owner_id, card_id) REFERENCES review_cards(owner_id, id)
  ) STRICT`,
  `CREATE INDEX review_study_queue ON review_study_items (owner_id, session_id, state, sort_order)`,
  `CREATE TABLE review_study_events (
    id TEXT PRIMARY KEY NOT NULL DEFAULT (${uuid}),
    owner_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    log_id TEXT UNIQUE REFERENCES review_logs(id),
    retry_item_id TEXT,
    rating TEXT NOT NULL CHECK (rating IN ('again','hard','good','easy')),
    revealed INTEGER NOT NULL CHECK (revealed IN (0,1)),
    recorded_at TEXT NOT NULL,
    previous_state TEXT CHECK (previous_state IS NULL OR json_valid(previous_state)),
    next_revision INTEGER,
    sequence INTEGER NOT NULL,
    UNIQUE (owner_id, session_id, item_id),
    UNIQUE (owner_id, session_id, id),
    UNIQUE (owner_id, session_id, sequence),
    FOREIGN KEY (owner_id, session_id, item_id) REFERENCES review_study_items(owner_id, session_id, id),
    FOREIGN KEY (owner_id, session_id, retry_item_id) REFERENCES review_study_items(owner_id, session_id, id)
  ) STRICT`,
  `CREATE TABLE review_study_undo (
    owner_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (owner_id, event_id),
    FOREIGN KEY (owner_id, session_id, event_id) REFERENCES review_study_events(owner_id, session_id, id)
  ) STRICT`,
  `CREATE VIEW effective_review_logs AS
   SELECT log.* FROM review_logs log WHERE NOT EXISTS (
     SELECT 1 FROM review_study_events event JOIN review_study_undo undo
       ON undo.owner_id = event.owner_id AND undo.session_id = event.session_id AND undo.event_id = event.id
       WHERE event.owner_id = log.owner_id AND event.log_id = log.id
   )`,
] as const;
