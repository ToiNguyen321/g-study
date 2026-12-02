const identity = `
  id TEXT NOT NULL PRIMARY KEY DEFAULT (lower(
    hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
    substr(hex(randomblob(2)), 2) || '-' ||
    substr('89ab', 1 + abs(random() % 4), 1) ||
    substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))
  )),
  owner_id TEXT NOT NULL REFERENCES local_profiles (id),
  created_at TEXT NOT NULL
`;
const mutable = `
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1)
`;

/** Extends practice to immutable speaking submissions while preserving v11 history. */
export const speakingMigration = [
  `ALTER TABLE recording_drafts ADD COLUMN speaking_mode TEXT NOT NULL DEFAULT 'readAloud'
    CHECK (speaking_mode IN ('listenRepeat', 'readAloud'))`,
  `ALTER TABLE assessments RENAME TO assessments_before_speaking`,
  `ALTER TABLE practice_attempts RENAME TO attempts_before_speaking`,
  `ALTER TABLE practice_sessions RENAME TO sessions_before_speaking`,
  `CREATE TABLE practice_sessions (
    ${identity},
    language_profile_id TEXT NOT NULL,
    material_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('translation', 'dictation', 'speaking')),
    started_at TEXT NOT NULL,
    ended_at TEXT,
    UNIQUE (owner_id, id, type, material_id),
    FOREIGN KEY (owner_id, language_profile_id) REFERENCES language_profiles (owner_id, id),
    FOREIGN KEY (owner_id, material_id) REFERENCES materials (owner_id, id)
  ) STRICT`,
  `CREATE TABLE practice_attempts (
    ${identity},
    ${mutable},
    session_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('translation', 'dictation', 'speaking')),
    material_id TEXT NOT NULL,
    segment_id TEXT NOT NULL,
    content_version INTEGER NOT NULL,
    source_language TEXT NOT NULL,
    target_language TEXT NOT NULL CHECK (type <> 'translation' OR target_language <> source_language),
    reference_text TEXT NOT NULL CHECK (length(reference_text) > 0),
    user_answer TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'abandoned')),
    transcript_revealed INTEGER NOT NULL DEFAULT 0 CHECK (transcript_revealed IN (0, 1)),
    recording_asset_id TEXT,
    speaking_mode TEXT CHECK (speaking_mode IN ('listenRepeat', 'readAloud', 'shadowing')),
    CHECK ((type = 'speaking' AND recording_asset_id IS NOT NULL AND speaking_mode IS NOT NULL
            AND status = 'submitted' AND transcript_revealed = 0 AND source_language = target_language)
        OR (type <> 'speaking' AND recording_asset_id IS NULL AND speaking_mode IS NULL)),
    CHECK (type <> 'translation' OR (transcript_revealed = 0 AND (status <> 'submitted' OR length(user_answer) > 0))),
    UNIQUE (owner_id, id),
    FOREIGN KEY (owner_id, session_id, type, material_id)
      REFERENCES practice_sessions (owner_id, id, type, material_id),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id)
      REFERENCES segments (owner_id, material_id, content_version, id),
    FOREIGN KEY (owner_id, material_id, content_version, segment_id, recording_asset_id)
      REFERENCES audio_assets (owner_id, material_id, content_version, segment_id, id)
  ) STRICT`,
  `CREATE TABLE assessments (
    ${identity},
    attempt_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    model TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    schema_version INTEGER NOT NULL CHECK (schema_version >= 1),
    summary TEXT NOT NULL,
    score REAL CHECK (score BETWEEN 0 AND 100),
    metrics TEXT NOT NULL CHECK (json_valid(metrics) AND json_type(metrics) = 'object'),
    errors TEXT NOT NULL CHECK (json_valid(errors) AND json_type(errors) = 'array'),
    corrected_text TEXT,
    transcript TEXT,
    suggestions TEXT NOT NULL CHECK (json_valid(suggestions) AND json_type(suggestions) = 'array'),
    FOREIGN KEY (owner_id, attempt_id) REFERENCES practice_attempts (owner_id, id)
  ) STRICT`,
  `INSERT INTO practice_sessions (id, owner_id, created_at, language_profile_id, material_id, type, started_at, ended_at)
   SELECT id, owner_id, created_at, language_profile_id, material_id, type, started_at, ended_at
   FROM sessions_before_speaking`,
  `INSERT INTO practice_attempts (id, owner_id, created_at, updated_at, deleted_at, revision, session_id,
          type, material_id, segment_id, content_version, source_language, target_language, reference_text,
          user_answer, status, transcript_revealed)
   SELECT id, owner_id, created_at, updated_at, deleted_at, revision, session_id,
          type, material_id, segment_id, content_version, source_language, target_language, reference_text,
          user_answer, status, transcript_revealed FROM attempts_before_speaking`,
  `INSERT INTO assessments (id, owner_id, created_at, attempt_id, provider, model, prompt_version, schema_version,
          summary, score, metrics, errors, corrected_text, transcript, suggestions)
   SELECT id, owner_id, created_at, attempt_id, provider, model, prompt_version, schema_version,
          summary, score, metrics, errors, corrected_text, transcript, suggestions FROM assessments_before_speaking`,
  `DROP TABLE assessments_before_speaking`,
  `DROP TABLE attempts_before_speaking`,
  `DROP TABLE sessions_before_speaking`,
  `CREATE UNIQUE INDEX practice_active_draft ON practice_attempts
    (owner_id, type, material_id, content_version, segment_id, source_language, target_language)
    WHERE status = 'draft' AND deleted_at IS NULL`,
  `CREATE INDEX practice_attempt_history ON practice_attempts
    (owner_id, material_id, type, updated_at DESC, id DESC) WHERE status = 'submitted' AND deleted_at IS NULL`,
  `CREATE INDEX practice_session_attempts ON practice_attempts (owner_id, session_id, created_at)`,
  `CREATE INDEX assessment_history ON assessments (owner_id, attempt_id, created_at DESC, id DESC)`,
  `CREATE UNIQUE INDEX speaking_recording_submission ON practice_attempts (owner_id, recording_asset_id)
    WHERE type = 'speaking' AND deleted_at IS NULL`,
] as const;
