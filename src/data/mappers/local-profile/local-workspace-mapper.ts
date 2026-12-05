import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { isThemeMode } from '@/domain/entities/local-profile/theme-mode';

export function readText(row: SqliteRow | undefined, field: string): string {
  const value = row?.[field];
  if (typeof value !== 'string') {
    throw new Error(`Invalid local database field: ${field}.`);
  }
  return value;
}

function readNullableText(row: SqliteRow, field: string): string | null {
  return row[field] === null ? null : readText(row, field);
}

function readInteger(row: SqliteRow, field: string): number {
  const value = row[field];
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`Invalid local database field: ${field}.`);
  }
  return value;
}

function mapRecord(row: SqliteRow) {
  return {
    id: readText(row, 'id'),
    ownerId: readText(row, 'owner_id'),
    createdAt: readText(row, 'created_at'),
    updatedAt: readText(row, 'updated_at'),
    deletedAt: readNullableText(row, 'deleted_at'),
    revision: readInteger(row, 'revision'),
  };
}

/** Maps one stored learning profile independently of the currently active profile. */
export function mapLanguageProfile(
  language: SqliteRow,
): LocalWorkspace['languageProfile'] {
  return {
    ...mapRecord(language),
    targetLanguage: readText(language, 'target_language'),
    explanationLanguage: readText(language, 'explanation_language'),
    locale: readText(language, 'locale'),
    dailyReviewGoal: readInteger(language, 'daily_review_goal'),
    preferredVoice: readNullableText(language, 'preferred_voice'),
  };
}

export function mapWorkspace(
  owner: SqliteRow,
  language: SqliteRow,
  settings: SqliteRow,
): LocalWorkspace {
  const aiEnabled = readInteger(settings, 'ai_enabled');
  if (aiEnabled !== 0 && aiEnabled !== 1) {
    throw new Error('Invalid local database field: ai_enabled.');
  }
  const autoSaveHighlightedVocabulary = readInteger(
    settings,
    'auto_save_highlighted_vocabulary',
  );
  if (
    autoSaveHighlightedVocabulary !== 0 &&
    autoSaveHighlightedVocabulary !== 1
  ) {
    throw new Error(
      'Invalid local database field: auto_save_highlighted_vocabulary.',
    );
  }
  const themeMode = settings.theme_mode;
  const onboardingCompleted = readInteger(settings, 'onboarding_completed');
  if (onboardingCompleted !== 0 && onboardingCompleted !== 1)
    throw new Error('Invalid onboarding state.');
  if (!isThemeMode(themeMode)) {
    throw new Error('Invalid local database field: theme_mode.');
  }
  return {
    profile: {
      id: readText(owner, 'id'),
      createdAt: readText(owner, 'created_at'),
    },
    languageProfile: mapLanguageProfile(language),
    settings: {
      ...mapRecord(settings),
      activeLanguageProfileId: readText(settings, 'active_language_profile_id'),
      aiEnabled: aiEnabled === 1,
      providerConfigId: readNullableText(settings, 'provider_config_id'),
      uiLocale: readText(settings, 'ui_locale'),
      primaryLanguage: readText(settings, 'primary_language'),
      onboardingCompleted: onboardingCompleted === 1,
      themeMode,
      autoSaveHighlightedVocabulary: autoSaveHighlightedVocabulary === 1,
    },
  };
}
