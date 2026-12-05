import type { ResultState } from '@/core/result-state';
import type {
  SqliteDatabase,
  SqliteExecutor,
} from '@/data/datasources/local/sqlite/database';
import {
  mapLanguageProfile,
  mapWorkspace,
  readText,
} from '@/data/mappers/local-profile/local-workspace-mapper';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { LocalProfileRepository } from '@/domain/repositories/local-profile-repository';
import {
  resolveLearningLanguage,
  resolveUiLanguage,
} from '@/domain/services/language-capabilities';
import {
  parseLearningSetupDraft,
  parseLearningSetupDrafts,
  parseLearningSetupPreferences,
} from '@/domain/entities/local-profile/learning-setup';

const recordColumns =
  'id, owner_id, created_at, updated_at, deleted_at, revision';

async function loadWorkspace(
  executor: SqliteExecutor,
): Promise<LocalWorkspace | null> {
  const {
    rows: [settings],
  } = await executor.execute(
    `SELECT ${recordColumns}, active_language_profile_id, ai_enabled, provider_config_id, ui_locale, theme_mode,
            auto_save_highlighted_vocabulary, primary_language, onboarding_completed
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

async function createDefaults(
  executor: SqliteExecutor,
  timestamp: string,
  firstRunSetup: boolean,
) {
  let uiLocale: 'vi' | 'en' = 'vi';
  if (firstRunSetup) {
    try {
      uiLocale = resolveUiLanguage(
        Intl.DateTimeFormat().resolvedOptions().locale,
      );
    } catch {
      uiLocale = 'en';
    }
  }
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
       (owner_id, created_at, updated_at, active_language_profile_id, ai_enabled, provider_config_id, ui_locale, onboarding_completed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      ownerId,
      timestamp,
      timestamp,
      readText(language, 'id'),
      0,
      null,
      uiLocale,
      firstRunSetup ? 0 : 1,
    ],
  );
}

/** Creates the app-local profile repository. A failed seed rolls back the full graph. */
export function createSqliteLocalProfileRepository(
  database: SqliteDatabase,
  now: () => Date,
  firstRunSetup = false,
): LocalProfileRepository {
  async function updateSetting(
    { id, ownerId }: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    column:
      | 'theme_mode'
      | 'auto_save_highlighted_vocabulary'
      | 'ui_locale'
      | 'primary_language',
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
    async readLearningSetupDraft(ownerId, profileId) {
      try {
        const {
          rows: [row],
        } = await database.execute(
          'SELECT onboarding_draft FROM app_settings WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL',
          [ownerId, profileId],
        );
        if (!row) throw new Error('Active profile unavailable.');
        if (
          row.onboarding_draft !== null &&
          typeof row.onboarding_draft !== 'string'
        )
          throw new Error('Invalid setup draft.');
        const drafts = parseLearningSetupDrafts(row.onboarding_draft);
        if (!drafts) throw new Error('Invalid setup draft.');
        return {
          kind: 'right',
          value: drafts.find(draft => draft.profileId === profileId) ?? null,
        };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async saveLearningSetupDraft(ownerId, draft) {
      try {
        const raw = JSON.stringify(draft);
        if (!parseLearningSetupDraft(raw, draft.profileId))
          throw new Error('Invalid setup draft.');
        await database.transaction(async tx => {
          const {
            rows: [row],
          } = await tx.execute(
            'SELECT onboarding_draft FROM app_settings WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL',
            [ownerId, draft.profileId],
          );
          if (
            !row ||
            (row.onboarding_draft !== null &&
              typeof row.onboarding_draft !== 'string')
          )
            throw new Error('Active profile unavailable.');
          const drafts = parseLearningSetupDrafts(row.onboarding_draft);
          if (!drafts) throw new Error('Invalid setup draft.');
          const merged = JSON.stringify([
            ...drafts.filter(item => item.profileId !== draft.profileId),
            draft,
          ]);
          if (!parseLearningSetupDrafts(merged))
            throw new Error('Setup drafts exceed the limit.');
          await tx.execute(
            'UPDATE app_settings SET onboarding_draft = ? WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL',
            [merged, ownerId, draft.profileId],
          );
        });
        return { kind: 'right', value: undefined };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async discardLearningSetupDraft(ownerId, profileId, discardCorrupt) {
      try {
        await database.transaction(async tx => {
          const { rows: [row] } = await tx.execute('SELECT onboarding_draft FROM app_settings WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL', [ownerId, profileId]);
          if (!row || (row.onboarding_draft !== null && typeof row.onboarding_draft !== 'string')) throw new Error('Active profile unavailable.');
          const drafts = parseLearningSetupDrafts(row.onboarding_draft);
          if (!drafts && !discardCorrupt) throw new Error('Draft storage is invalid.');
          const remaining = drafts?.filter(item => item.profileId !== profileId) ?? [];
          await tx.execute('UPDATE app_settings SET onboarding_draft = ? WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL', [remaining.length ? JSON.stringify(remaining) : null, ownerId, profileId]);
        });
        return { kind: 'right', value: undefined };
      } catch (cause) { return { kind: 'left', error: { code: 'storage', cause } }; }
    },
    async completeLearningSetup(ownerId, draft) {
      try {
        if (!parseLearningSetupDraft(JSON.stringify(draft), draft.profileId))
          throw new Error('Invalid setup draft.');
        await database.transaction(async tx => {
          const language = await tx.execute(
            'SELECT target_language, explanation_language FROM language_profiles WHERE owner_id = ? AND id = ? AND deleted_at IS NULL',
            [ownerId, draft.profileId],
          );
          const target = language.rows[0]?.target_language;
          const explanation = language.rows[0]?.explanation_language;
          if (
            typeof target !== 'string' ||
            typeof explanation !== 'string' ||
            target === explanation ||
            (draft.primaryLanguage ===
              (resolveLearningLanguage(target)?.language ?? target) &&
              !draft.explanationExplicit)
          )
            throw new Error('An explicit explanation language is required.');
          const existing = await tx.execute(
            'SELECT onboarding_draft FROM app_settings WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL',
            [ownerId, draft.profileId],
          );
          const raw = existing.rows[0]?.onboarding_draft;
          if (raw !== null && typeof raw !== 'string')
            throw new Error('Active profile unavailable.');
          const drafts = parseLearningSetupDrafts(raw);
          if (!drafts) throw new Error('Invalid setup draft.');
          const remaining = drafts.filter(
            item => item.profileId !== draft.profileId,
          );
          const { rows } = await tx.execute(
            'UPDATE app_settings SET onboarding_draft = ?, onboarding_completed = 1, primary_language = COALESCE(?, primary_language), ui_locale = COALESCE(?, ui_locale), updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND active_language_profile_id = ? AND singleton = 1 AND deleted_at IS NULL RETURNING id',
            [
              remaining.length ? JSON.stringify(remaining) : null,
              draft.primaryLanguage ?? null,
              draft.uiLocale ?? null,
              now().toISOString(),
              ownerId,
              draft.profileId,
            ],
          );
          if (rows.length !== 1) throw new Error('Active profile unavailable.');
          const result = await tx.execute(
            'UPDATE language_profiles SET learning_goals = ?, learning_level = ?, daily_study_minutes = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND id = ? AND deleted_at IS NULL RETURNING id',
            [
              JSON.stringify(draft.preferences.goals),
              draft.preferences.level,
              draft.preferences.dailyStudyMinutes,
              now().toISOString(),
              ownerId,
              draft.profileId,
            ],
          );
          if (result.rows.length !== 1) throw new Error('Profile unavailable.');
        });
        return { kind: 'right', value: undefined };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async readLearningSetup(ownerId, profileId) {
      try {
        const {
          rows: [row],
        } = await database.execute(
          'SELECT learning_goals, learning_level, daily_study_minutes FROM language_profiles WHERE owner_id = ? AND id = ? AND deleted_at IS NULL',
          [ownerId, profileId],
        );
        const preferences =
          row &&
          parseLearningSetupPreferences(
            row.learning_goals,
            row.learning_level,
            row.daily_study_minutes,
          );
        if (!preferences) throw new Error('Invalid learning preferences.');
        return { kind: 'right', value: preferences };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async saveLearningSetup(ownerId, profileId, preferences) {
      try {
        const encoded = JSON.stringify(preferences.goals);
        if (
          !parseLearningSetupPreferences(
            encoded,
            preferences.level,
            preferences.dailyStudyMinutes,
          )
        )
          throw new Error('Invalid learning preferences.');
        const { rows } = await database.execute(
          `UPDATE language_profiles SET learning_goals = ?, learning_level = ?, daily_study_minutes = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND id = ? AND deleted_at IS NULL RETURNING id`,
          [
            encoded,
            preferences.level,
            preferences.dailyStudyMinutes,
            now().toISOString(),
            ownerId,
            profileId,
          ],
        );
        if (rows.length !== 1) throw new Error('Profile unavailable.');
        return { kind: 'right', value: undefined };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async switchLanguageProfile(ownerId, profileId) {
      try {
        let workspace: LocalWorkspace | null = null;
        await database.transaction(async tx => {
          const {
            rows: [profile],
          } = await tx.execute(
            `SELECT target_language FROM language_profiles
             WHERE owner_id = ? AND id = ? AND deleted_at IS NULL AND archived = 0`,
            [ownerId, profileId],
          );
          if (
            !profile ||
            !resolveLearningLanguage(readText(profile, 'target_language'))
          ) {
            throw new Error('Language profile is unavailable.');
          }
          await tx.execute(
            `UPDATE app_settings SET active_language_profile_id = ?, updated_at = ?, revision = revision + 1
             WHERE owner_id = ? AND singleton = 1 AND deleted_at IS NULL AND active_language_profile_id <> ? RETURNING id`,
            [profileId, now().toISOString(), ownerId, profileId],
          );
          // No-op for the current profile, but never accept another owner's settings.
          workspace = await loadWorkspace(tx);
          if (
            !workspace ||
            workspace.profile.id !== ownerId ||
            workspace.languageProfile.id !== profileId
          ) {
            throw new Error('Language profile could not be selected.');
          }
        });
        if (!workspace) throw new Error('Workspace unavailable.');
        return { kind: 'right', value: workspace };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async listLanguageProfiles(ownerId) {
      try {
        const { rows } = await database.execute(
          `SELECT ${recordColumns}, target_language, explanation_language, locale, daily_review_goal, preferred_voice, archived
           FROM language_profiles WHERE owner_id = ? AND deleted_at IS NULL ORDER BY created_at, id`,
          [ownerId],
        );
        return {
          kind: 'right',
          value: rows.map(row => ({
            ...mapLanguageProfile(row),
            archived: row.archived === 1,
          })),
        };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async createLanguageProfile(ownerId, target, explanation) {
      try {
        // The existing app only verifies English learning with Vietnamese explanations.
        if (target !== 'en' || explanation !== 'vi')
          throw new Error('Language pair unavailable.');
        let result: LocalWorkspace['languageProfile'] | null = null;
        await database.transaction(async tx => {
          const current = await loadWorkspace(tx);
          if (!current || current.profile.id !== ownerId)
            throw new Error('Owner unavailable.');
          const columns = `${recordColumns}, target_language, explanation_language, locale, daily_review_goal, preferred_voice`;
          const existing = await tx.execute(
            `SELECT ${columns} FROM language_profiles WHERE owner_id = ? AND target_language = ? AND explanation_language = ? AND deleted_at IS NULL ORDER BY created_at, id LIMIT 1`,
            [ownerId, target, explanation],
          );
          if (existing.rows[0]) {
            result = mapLanguageProfile(existing.rows[0]);
            return;
          }
          const stamp = now().toISOString();
          const inserted = await tx.execute(
            `INSERT INTO language_profiles (owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING ${columns}`,
            [ownerId, stamp, stamp, target, explanation, 'en-US', 20],
          );
          result = mapLanguageProfile(inserted.rows[0]);
        });
        if (!result) throw new Error('Profile unavailable.');
        return { kind: 'right', value: result };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async setLanguageProfileArchived(ownerId, profileId, archived) {
      try {
        let workspace: LocalWorkspace | null = null;
        await database.transaction(async tx => {
          const current = await loadWorkspace(tx);
          if (!current || current.profile.id !== ownerId)
            throw new Error('Owner unavailable.');
          if (archived && current.languageProfile.id === profileId) {
            const { rows } = await tx.execute(
              `SELECT id, target_language FROM language_profiles
               WHERE owner_id = ? AND id <> ? AND archived = 0 AND deleted_at IS NULL ORDER BY created_at, id`,
              [ownerId, profileId],
            );
            const replacement = rows.find(row =>
              resolveLearningLanguage(readText(row, 'target_language')),
            );
            if (!replacement)
              throw new Error('A supported active profile is required.');
            await tx.execute(
              `UPDATE app_settings SET active_language_profile_id = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND singleton = 1`,
              [readText(replacement, 'id'), now().toISOString(), ownerId],
            );
          }
          const { rows } = await tx.execute(
            `UPDATE language_profiles SET archived = ?, updated_at = ?, revision = revision + 1
             WHERE owner_id = ? AND id = ? AND deleted_at IS NULL RETURNING id`,
            [Number(archived), now().toISOString(), ownerId, profileId],
          );
          if (rows.length !== 1) throw new Error('Profile unavailable.');
          workspace = await loadWorkspace(tx);
          if (!workspace) throw new Error('Workspace unavailable.');
        });
        if (!workspace) throw new Error('Workspace unavailable.');
        return { kind: 'right', value: workspace };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    setThemeMode: (scope, mode) => updateSetting(scope, 'theme_mode', mode),
    setUiLocale: (scope, locale) => updateSetting(scope, 'ui_locale', locale),
    setPrimaryLanguage: (scope, language) =>
      updateSetting(scope, 'primary_language', language),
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
           RETURNING ${recordColumns}, target_language, explanation_language, locale, daily_review_goal, preferred_voice`,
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
        return { kind: 'right', value: mapLanguageProfile(rows[0]) };
      } catch (cause) {
        return { kind: 'left', error: { code: 'storage', cause } };
      }
    },
    async initialize() {
      try {
        let workspace: LocalWorkspace | null = null;
        await database.transaction(async transaction => {
          const {
            rows: [active],
          } = await transaction.execute(
            `SELECT s.owner_id, p.target_language, p.archived, p.deleted_at
             FROM app_settings s LEFT JOIN language_profiles p
             ON p.owner_id = s.owner_id AND p.id = s.active_language_profile_id
             WHERE s.singleton = 1`,
          );
          if (
            active &&
            (typeof active.target_language !== 'string' ||
              active.archived !== 0 ||
              active.deleted_at !== null ||
              !resolveLearningLanguage(active.target_language))
          ) {
            const ownerId = readText(active, 'owner_id');
            const candidates = await transaction.execute(
              'SELECT id, target_language FROM language_profiles WHERE owner_id = ? AND archived = 0 AND deleted_at IS NULL ORDER BY created_at, id',
              [ownerId],
            );
            const replacement = candidates.rows.find(row =>
              resolveLearningLanguage(readText(row, 'target_language')),
            );
            if (!replacement)
              throw new Error('No supported active profile is available.');
            // Repair only the active pointer; never replace or delete user profiles.
            await transaction.execute(
              'UPDATE app_settings SET active_language_profile_id = ?, updated_at = ?, revision = revision + 1 WHERE owner_id = ? AND singleton = 1',
              [readText(replacement, 'id'), now().toISOString(), ownerId],
            );
          }
          workspace = await loadWorkspace(transaction);
          if (workspace === null) {
            await createDefaults(
              transaction,
              now().toISOString(),
              firstRunSetup,
            );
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
