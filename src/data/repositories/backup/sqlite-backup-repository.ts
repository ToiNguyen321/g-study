import { pruneEndedStudyQueue } from '@/data/datasources/local/sqlite/maintenance/review-study-queue';
import type {
  SqliteDatabase,
  SqliteExecutor,
  SqliteParameter,
} from '@/data/datasources/local/sqlite/database';
import { backupFailure } from '@/domain/entities/backup/backup';
import type {
  BackupAssetRow,
  BackupData,
  BackupRepository,
  BackupResult,
} from '@/domain/entities/backup/backup';

const tableColumns = {
  daily_english_preferences: [
    'owner_id',
    'language_profile_id',
    'enabled',
    'show_translation',
    'rotation',
  ],
  daily_english_snapshots: [
    'owner_id',
    'language_profile_id',
    'local_date',
    'snapshot',
  ],
  study_preferences: [
    'owner_id',
    'language_profile_id',
    'daily_minutes',
    'tracking_started_at',
  ],
  study_segments: [
    'id',
    'owner_id',
    'language_profile_id',
    'activity',
    'material_id',
    'content_version',
    'started_at',
    'ended_at',
    'active_duration_ms',
    'revision',
    'created_at',
    'updated_at',
    'last_checkpoint_at',
    'attempt_id',
  ],
  catalog_deck_links: [
    'owner_id',
    'language_profile_id',
    'catalog_deck_id',
    'deck_id',
  ],
  learning_levels: [
    'owner_id',
    'language_profile_id',
    'level',
    'source',
    'attempt_id',
    'updated_at',
  ],
  placement_attempts: [
    'id',
    'owner_id',
    'language_profile_id',
    'definition',
    'answers',
    'started_at',
    'submitted_at',
    'invalidated_at',
    'elapsed_ms',
    'result',
  ],
  catalog_material_links: [
    'owner_id',
    'language_profile_id',
    'lesson_id',
    'version',
    'material_id',
    'snapshot',
    'completed_at',
  ],
  catalog_quiz_attempts: [
    'id',
    'owner_id',
    'language_profile_id',
    'lesson_id',
    'version',
    'material_id',
    'snapshot',
    'answers',
    'score',
    'submitted_at',
    'elapsed_ms',
    'invalidated_at',
  ],

  vocabulary_decks: [
    'id',
    'owner_id',
    'language_profile_id',
    'name',
    'normalized_name',
    'archived',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
  ],
  vocabulary_deck_items: [
    'id',
    'owner_id',
    'deck_id',
    'sense_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
  ],
  local_profiles: ['id', 'singleton', 'created_at'],
  language_profiles: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'target_language',
    'explanation_language',
    'locale',
    'daily_review_goal',
    'preferred_voice',
  ],
  app_settings: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'singleton',
    'active_language_profile_id',
    'ai_enabled',
    'provider_config_id',
    'ui_locale',
    'theme_mode',
    'reading_font_size',
    'reading_line_spacing',
    'auto_save_highlighted_vocabulary',
    'onboarding_completed',
    'onboarding_material_id',
  ],
  materials: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'language_profile_id',
    'title',
    'source_text',
    'seed_key',
    'source_url',
    'tags',
    'search_title',
    'search_tags',
    'content_version',
    'archived',
  ],
  segments: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'material_id',
    'content_version',
    'order_index',
    'text',
    'start_offset',
    'end_offset',
  ],
  reading_progress: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'material_id',
    'content_version',
    'segment_id',
  ],
  annotations: [
    'id',
    'owner_id',
    'material_id',
    'content_version',
    'segment_id',
    'start_offset',
    'end_offset',
    'selected_text',
    'kind',
    'note',
    'color',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
  ],
  vocabulary: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'language_profile_id',
    'surface_form',
    'normalized_form',
    'type',
    'status',
    'archived',
    'lemma',
    'phonetic',
    'part_of_speech',
    'personal_note',
  ],
  vocabulary_senses: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'vocabulary_id',
    'explanation_language',
    'source_attribution',
    'meaning',
    'normalized_meaning',
    'definition',
    'example',
    'example_translation',
  ],
  vocabulary_occurrences: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'vocabulary_id',
    'sense_id',
    'material_id',
    'segment_id',
    'content_version',
    'start_offset',
    'end_offset',
    'selected_text',
    'context_snapshot',
  ],
  review_cards: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'vocabulary_id',
    'sense_id',
    'direction',
    'due_at',
    'interval_days',
    'repetitions',
    'lapses',
    'last_reviewed_at',
    'suspended',
    'scheduler_state',
  ],
  review_logs: [
    'id',
    'owner_id',
    'card_id',
    'action_id',
    'rating',
    'reviewed_at',
    'previous_due_at',
    'next_due_at',
    'interval_days',
    'created_at',
  ],
  review_study_sessions: [
    'id',
    'owner_id',
    'language_profile_id',
    'material_id',
    'content_version',
    'tag',
    'vocabulary_id',
    'sense_id',
    'mode',
    'reveal',
    'direction',
    'filter',
    'card_limit',
    'status',
    'started_at',
    'ended_at',
    'current_item_id',
    'shuffle_seed',
    'deck_id',
  ],
  review_study_items: [
    'id',
    'owner_id',
    'session_id',
    'card_id',
    'sort_order',
    'available_at',
    'state',
    'initial',
  ],
  review_study_events: [
    'id',
    'owner_id',
    'session_id',
    'item_id',
    'log_id',
    'retry_item_id',
    'rating',
    'revealed',
    'recorded_at',
    'previous_state',
    'next_revision',
    'sequence',
  ],
  review_study_undo: ['owner_id', 'session_id', 'event_id', 'created_at'],
  translations: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'material_id',
    'segment_id',
    'content_version',
    'source_language',
    'target_language',
    'translated_text',
    'origin',
    'provider',
    'model',
  ],
  audio_assets: [
    'id',
    'owner_id',
    'material_id',
    'segment_id',
    'content_version',
    'kind',
    'mime_type',
    'relative_path',
    'byte_length',
    'duration_ms',
    'status',
    'text_hash',
    'cache_key',
    'locale',
    'voice',
    'model',
    'checksum',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
  ],
  recording_drafts: [
    'owner_id',
    'material_id',
    'content_version',
    'segment_id',
    'audio_asset_id',
    'speaking_mode',
  ],
  practice_sessions: [
    'id',
    'owner_id',
    'created_at',
    'language_profile_id',
    'material_id',
    'type',
    'started_at',
    'ended_at',
  ],
  practice_attempts: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'session_id',
    'type',
    'material_id',
    'segment_id',
    'content_version',
    'source_language',
    'target_language',
    'reference_text',
    'user_answer',
    'status',
    'transcript_revealed',
    'recording_asset_id',
    'speaking_mode',
  ],
  assessments: [
    'id',
    'owner_id',
    'created_at',
    'attempt_id',
    'provider',
    'model',
    'prompt_version',
    'schema_version',
    'summary',
    'score',
    'metrics',
    'errors',
    'corrected_text',
    'transcript',
    'suggestions',
    'pronunciation_job_id',
    'pronunciation_details',
  ],
  mistakes: [
    'id',
    'owner_id',
    'created_at',
    'updated_at',
    'deleted_at',
    'revision',
    'language_profile_id',
    'attempt_id',
    'assessment_id',
    'error_index',
    'practice_type',
    'material_id',
    'segment_id',
    'content_version',
    'type',
    'original',
    'correction',
    'explanation',
    'reference_text',
    'user_answer',
    'status',
  ],
} as const;

type TableName = keyof typeof tableColumns;

const deleteOrder: TableName[] = [
  'daily_english_preferences',
  'daily_english_snapshots',
  'study_segments',
  'study_preferences',
  'catalog_deck_links',
  'learning_levels',
  'placement_attempts',
  'catalog_material_links',
  'catalog_quiz_attempts',

  'mistakes',
  'review_study_undo',
  'review_study_events',
  'review_study_items',
  'review_study_sessions',
  'review_logs',
  'review_cards',
  'assessments',
  'practice_attempts',
  'practice_sessions',
  'recording_drafts',
  'audio_assets',
  'translations',
  'vocabulary_occurrences',
  'vocabulary_deck_items',
  'vocabulary_decks',
  'vocabulary_senses',
  'vocabulary',
  'annotations',
  'reading_progress',
  'segments',
  'materials',
  'app_settings',
  'language_profiles',
  'local_profiles',
];

function bindParameter(value: unknown): SqliteParameter {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number'
  ) {
    return value;
  }
  throw new Error('Invalid SQLite backup parameter.');
}

async function selectTable(
  tx: SqliteExecutor,
  table: TableName,
  ownerId: string,
) {
  const cols = tableColumns[table].join(', ');
  const where = table === 'local_profiles' ? 'id = ?' : 'owner_id = ?';
  const { rows } = await tx.execute(
    `SELECT ${cols} FROM ${table} WHERE ${where}`,
    [ownerId],
  );
  return rows;
}

async function insertRows(
  tx: SqliteExecutor,
  table: TableName,
  rows: Record<string, unknown>[],
) {
  if (rows.length === 0) return;
  const cols = tableColumns[table];
  const placeholders = cols.map(() => '?').join(', ');
  const sql = `INSERT INTO ${table} (${cols.join(
    ', ',
  )}) VALUES (${placeholders})`;
  for (const row of rows) {
    const params = cols.map(col =>
      bindParameter(row[col] ?? (col === 'onboarding_completed' ? 1 : null)),
    );
    await tx.execute(sql, params);
  }
}

export function createSqliteBackupRepository(
  database: SqliteDatabase,
): BackupRepository {
  return {
    async readSnapshot(): Promise<BackupResult<BackupData>> {
      try {
        let data: BackupData | undefined;
        await database.transaction(async tx => {
          const {
            rows: [owner],
          } = await tx.execute(
            `SELECT ${tableColumns.local_profiles.join(
              ', ',
            )} FROM local_profiles WHERE singleton = 1`,
          );
          if (!owner || typeof owner.id !== 'string') {
            throw new Error('Missing local profile.');
          }
          const ownerId = owner.id;
          const [appSettings] = await selectTable(tx, 'app_settings', ownerId);
          if (!appSettings) {
            throw new Error('Missing app settings.');
          }
          data = {
            dailyEnglishPreferences: await selectTable(
              tx,
              'daily_english_preferences',
              ownerId,
            ),
            dailyEnglishSnapshots: await selectTable(
              tx,
              'daily_english_snapshots',
              ownerId,
            ),
            localProfile: owner,
            languageProfiles: await selectTable(
              tx,
              'language_profiles',
              ownerId,
            ),
            appSettings: {
              ...appSettings,
              ai_enabled: 0,
              provider_config_id: null,
            },
            studyPreferences: await selectTable(
              tx,
              'study_preferences',
              ownerId,
            ),
            studySegments: await selectTable(tx, 'study_segments', ownerId),
            catalogDeckLinks: await selectTable(
              tx,
              'catalog_deck_links',
              ownerId,
            ),
            learningLevels: await selectTable(tx, 'learning_levels', ownerId),
            placementAttempts: await selectTable(
              tx,
              'placement_attempts',
              ownerId,
            ),
            catalogMaterialLinks: await selectTable(
              tx,
              'catalog_material_links',
              ownerId,
            ),
            catalogQuizAttempts: await selectTable(
              tx,
              'catalog_quiz_attempts',
              ownerId,
            ),
            materials: await selectTable(tx, 'materials', ownerId),
            segments: await selectTable(tx, 'segments', ownerId),
            readingProgress: await selectTable(tx, 'reading_progress', ownerId),
            annotations: await selectTable(tx, 'annotations', ownerId),
            vocabulary: await selectTable(tx, 'vocabulary', ownerId),
            vocabularySenses: await selectTable(
              tx,
              'vocabulary_senses',
              ownerId,
            ),
            vocabularyOccurrences: await selectTable(
              tx,
              'vocabulary_occurrences',
              ownerId,
            ),
            vocabularyDecks: await selectTable(tx, 'vocabulary_decks', ownerId),
            vocabularyDeckItems: await selectTable(
              tx,
              'vocabulary_deck_items',
              ownerId,
            ),
            reviewCards: await selectTable(tx, 'review_cards', ownerId),
            reviewLogs: await selectTable(tx, 'review_logs', ownerId),
            reviewStudySessions: await selectTable(
              tx,
              'review_study_sessions',
              ownerId,
            ),
            reviewStudyItems: await selectTable(
              tx,
              'review_study_items',
              ownerId,
            ),
            reviewStudyEvents: await selectTable(
              tx,
              'review_study_events',
              ownerId,
            ),
            reviewStudyUndo: await selectTable(
              tx,
              'review_study_undo',
              ownerId,
            ),
            translations: await selectTable(tx, 'translations', ownerId),
            audioAssets: (await selectTable(
              tx,
              'audio_assets',
              ownerId,
            )) as BackupAssetRow[],
            recordingDrafts: await selectTable(tx, 'recording_drafts', ownerId),
            practiceSessions: await selectTable(
              tx,
              'practice_sessions',
              ownerId,
            ),
            practiceAttempts: await selectTable(
              tx,
              'practice_attempts',
              ownerId,
            ),
            assessments: await selectTable(tx, 'assessments', ownerId),
            mistakes: await selectTable(tx, 'mistakes', ownerId),
          };
        });
        return data ? { kind: 'right', value: data } : backupFailure('storage');
      } catch {
        return backupFailure('storage');
      }
    },

    async restoreSnapshot(data): Promise<BackupResult<void>> {
      try {
        await database.transaction(async tx => {
          await tx.execute('DELETE FROM ai_cache');
          await tx.execute('DELETE FROM vocabulary_import_receipts');
          for (const table of deleteOrder) {
            await tx.execute(`DELETE FROM ${table}`);
          }

          await insertRows(tx, 'local_profiles', [data.localProfile]);
          await insertRows(tx, 'language_profiles', data.languageProfiles);
          // Restoring an existing workspace must not force the first-run flow.
          await insertRows(tx, 'app_settings', [
            {
              ...data.appSettings,
              onboarding_completed: 1,
              onboarding_material_id: null,
            },
          ]);
          await insertRows(
            tx,
            'daily_english_preferences',
            data.dailyEnglishPreferences ?? [],
          );
          await insertRows(
            tx,
            'daily_english_snapshots',
            data.dailyEnglishSnapshots ?? [],
          );
          await insertRows(
            tx,
            'study_preferences',
            data.studyPreferences ?? [],
          );
          await insertRows(tx, 'study_segments', data.studySegments ?? []);
          await insertRows(tx, 'materials', data.materials);
          await insertRows(tx, 'learning_levels', data.learningLevels ?? []);
          await insertRows(
            tx,
            'placement_attempts',
            data.placementAttempts ?? [],
          );
          await insertRows(
            tx,
            'catalog_material_links',
            data.catalogMaterialLinks ?? [],
          );
          await insertRows(
            tx,
            'catalog_quiz_attempts',
            data.catalogQuizAttempts ?? [],
          );
          await insertRows(tx, 'segments', data.segments);
          await insertRows(tx, 'reading_progress', data.readingProgress);
          await insertRows(tx, 'annotations', data.annotations);
          await insertRows(tx, 'vocabulary', data.vocabulary);
          await insertRows(tx, 'vocabulary_senses', data.vocabularySenses);
          await insertRows(tx, 'vocabulary_decks', data.vocabularyDecks ?? []);
          await insertRows(
            tx,
            'catalog_deck_links',
            data.catalogDeckLinks ?? [],
          );
          await insertRows(
            tx,
            'vocabulary_deck_items',
            data.vocabularyDeckItems ?? [],
          );
          await insertRows(
            tx,
            'vocabulary_occurrences',
            data.vocabularyOccurrences,
          );
          await insertRows(tx, 'review_cards', data.reviewCards);
          await insertRows(tx, 'translations', data.translations);
          await insertRows(tx, 'audio_assets', data.audioAssets);
          await insertRows(tx, 'recording_drafts', data.recordingDrafts);
          await insertRows(tx, 'practice_sessions', data.practiceSessions);
          await insertRows(tx, 'practice_attempts', data.practiceAttempts);
          await insertRows(tx, 'assessments', data.assessments);
          await insertRows(tx, 'review_logs', data.reviewLogs);
          await insertRows(
            tx,
            'review_study_sessions',
            data.reviewStudySessions,
          );
          await insertRows(tx, 'review_study_items', data.reviewStudyItems);
          await insertRows(tx, 'review_study_events', data.reviewStudyEvents);
          await insertRows(tx, 'review_study_undo', data.reviewStudyUndo);
          await pruneEndedStudyQueue(tx);
          await insertRows(tx, 'mistakes', data.mistakes);

          const { rows: fkErrors } = await tx.execute(
            'PRAGMA foreign_key_check',
          );
          if (fkErrors.length > 0) {
            throw new Error('Foreign key validation failed during restore.');
          }
        });
        return { kind: 'right', value: undefined };
      } catch {
        return backupFailure('storage');
      }
    },
  };
}
