import type { ResultState } from '@/core/result-state';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import {
  mapWorkspace,
  readText,
} from '@/data/mappers/local-profile/local-workspace-mapper';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { LocalProfileRepository } from '@/domain/repositories/local-profile-repository';

const recordColumns =
  'id, owner_id, created_at, updated_at, deleted_at, revision';

async function loadWorkspace(
  executor: SqliteExecutor,
): Promise<LocalWorkspace | null> {
  const {
    rows: [settings],
  } = await executor.execute(
    `SELECT ${recordColumns}, active_language_profile_id, ai_enabled, provider_config_id, ui_locale, theme_mode,
            auto_save_highlighted_vocabulary
     FROM app_settings WHERE singleton = 1`,
  );
  if (settings === undefined) {
    return null;
  }
  const ownerId = readText(settings, 'owner_id');
  const languageId = readText(settings, 'active_language_profile_id');
  const {
    rows: [owner],
  } = await executor.execute(
    'SELECT id, created_at FROM local_profiles WHERE id = ?',
    [ownerId],
  );
  const {
    rows: [language],
  } = await executor.execute(
    `SELECT ${recordColumns}, target_language, explanation_language, locale, daily_review_goal, preferred_voice
     FROM language_profiles WHERE owner_id = ? AND id = ?`,
    [ownerId, languageId],
  );
  if (owner === undefined || language === undefined) {
    throw new Error('The local workspace has missing references.');
  }
  return mapWorkspace(owner, language, settings);
}

async function createDefaults(executor: SqliteExecutor, timestamp: string) {
  const {
    rows: [owner],
  } = await executor.execute(
    'INSERT INTO local_profiles (created_at) VALUES (?) RETURNING id',
    [timestamp],
  );
  const ownerId = readText(owner, 'id');
  const {
    rows: [language],
  } = await executor.execute(
    `INSERT INTO language_profiles
       (owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
     VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    [ownerId, timestamp, timestamp, 'en', 'vi', 'en-US', 20],
  );
  await executor.execute(
    `INSERT INTO app_settings
       (owner_id, created_at, updated_at, active_language_profile_id, ai_enabled, provider_config_id, ui_locale)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [ownerId, timestamp, timestamp, readText(language, 'id'), 0, null, 'vi'],
  );
}

/** Creates the app-local profile repository. A failed seed rolls back the full graph. */
export function createSqliteLocalProfileRepository(
  database: SqliteDatabase,
  now: () => Date,
): LocalProfileRepository {
  async function updateSetting(
    { id, ownerId }: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    column: 'theme_mode' | 'auto_save_highlighted_vocabulary',
    value: string | number,
  ): Promise<ResultState<void>> {
    try {
      const { rows } = await database.execute(
        `UPDATE app_settings
         SET ${column} = ?, updated_at = ?, revision = revision + 1
         WHERE id = ? AND owner_id = ? AND deleted_at IS NULL
         RETURNING id`,
        [value, now().toISOString(), id, ownerId],
      );
      if (rows.length !== 1) {
        throw new Error('The local settings could not be updated.');
      }
      return { kind: 'right', value: undefined };
    } catch (cause) {
      return { kind: 'left', error: { code: 'storage', cause } };
    }
  }

  return {
    setThemeMode: (scope, mode) => updateSetting(scope, 'theme_mode', mode),
    setAutoSaveHighlightedVocabulary(scope, enabled) {
      return updateSetting(
        scope,
        'auto_save_highlighted_vocabulary',
        Number(enabled),
      );
    },
    async updateLearningPreferences({ id, ownerId }, input) {
      if (
        input.dailyReviewGoal !== undefined &&
        (!Number.isSafeInteger(input.dailyReviewGoal) ||
          input.dailyReviewGoal < 1 ||
          input.dailyReviewGoal > 100)
      ) {
        return {
          kind: 'left',
          error: {
            code: 'storage',
            cause: new Error('Invalid daily review goal.'),
          },
        };
      }
      try {
        const { rows } = await database.execute(
          `UPDATE language_profiles
           SET daily_review_goal = COALESCE(?, daily_review_goal), locale = COALESCE(?, locale), preferred_voice = ?, updated_at = ?, revision = revision + 1
           WHERE id = ? AND owner_id = ? AND deleted_at IS NULL
           RETURNING id`,
          [
            input.dailyReviewGoal ?? null,
            input.locale ?? null,
            input.preferredVoice,
            now().toISOString(),
            id,
            ownerId,
          ],
        );
        if (rows.length !== 1) {
          throw new Error('The language profile could not be updated.');
        }
        const workspace = await loadWorkspace(database);
        if (!workspace) {
          throw new Error('The local workspace could not be reloaded.');
        }
        return { kind: 'right', value: workspace.languageProfile };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async initialize() {
      try {
        let workspace: LocalWorkspace | null = null;
        await database.transaction(async transaction => {
          workspace = await loadWorkspace(transaction);
          if (workspace === null) {
            await createDefaults(transaction, now().toISOString());
            workspace = await loadWorkspace(transaction);
            if (workspace === null) {
              throw new Error('The local workspace was not created.');
            }
          }
        });
        if (workspace === null) {
          throw new Error('The local workspace could not be loaded.');
        }
        return { kind: 'right', value: workspace };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
  };
}
