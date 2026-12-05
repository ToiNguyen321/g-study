import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type {
  LearningSetupDraft,
  LearningSetupPreferences,
} from '@/domain/entities/local-profile/learning-setup';

export type LearningPreferencesInput = {
  dailyReviewGoal?: number;
  locale?: string;
  preferredVoice: string | null;
};

export interface LocalProfileRepository {
  /** Reads durable learning preferences for one scoped profile. */
  readLearningSetup(
    ownerId: string,
    profileId: string,
  ): Promise<ResultState<LearningSetupPreferences>>;
  /** Saves validated learning preferences without altering the profile language pair. */
  saveLearningSetup(
    ownerId: string,
    profileId: string,
    preferences: LearningSetupPreferences,
  ): Promise<ResultState<void>>;
  /** Loads a scope-checked, validated setup draft if present. */
  readLearningSetupDraft(
    ownerId: string,
    profileId: string,
  ): Promise<ResultState<LearningSetupDraft | null>>;
  /** Stores a small versioned draft for the active profile. */
  saveLearningSetupDraft(
    ownerId: string,
    draft: LearningSetupDraft,
  ): Promise<ResultState<void>>;
  /** Discards a profile draft; corrupt draft storage may be cleared only after confirmation. */
  discardLearningSetupDraft(ownerId: string, profileId: string, discardCorrupt: boolean): Promise<ResultState<void>>;
  /** Commits setup and clears its draft in a single transaction. */
  completeLearningSetup(
    ownerId: string,
    draft: LearningSetupDraft,
  ): Promise<ResultState<void>>;
  /** Loads the existing local workspace or creates its default graph atomically. */
  initialize(): Promise<ResultState<LocalWorkspace>>;
  /** Selects an existing supported profile belonging to this owner atomically. */
  switchLanguageProfile(
    ownerId: string,
    profileId: string,
  ): Promise<ResultState<LocalWorkspace>>;
  /** Lists all non-deleted profiles, including archived profiles. */
  listLanguageProfiles(
    ownerId: string,
  ): Promise<
    ResultState<
      Array<LocalWorkspace['languageProfile'] & { archived: boolean }>
    >
  >;
  /** Archives or restores a profile without deleting its learning data. */
  setLanguageProfileArchived(
    ownerId: string,
    profileId: string,
    archived: boolean,
  ): Promise<ResultState<LocalWorkspace>>;
  /** Creates the supported pair or returns its existing profile without changing it. */
  createLanguageProfile(
    ownerId: string,
    target: string,
    explanation: string,
  ): Promise<ResultState<LocalWorkspace['languageProfile']>>;
  setThemeMode(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    mode: ThemeMode,
  ): Promise<ResultState<void>>;
  /** Persists the interface language without changing learning-profile identity. */
  setUiLocale(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    locale: 'vi' | 'en',
  ): Promise<ResultState<void>>;
  /** Changes only the default explanation language for future profiles. */
  setPrimaryLanguage(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    language: 'vi' | 'en',
  ): Promise<ResultState<void>>;
  setAutoSaveHighlightedVocabulary(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    enabled: boolean,
  ): Promise<ResultState<void>>;
  updateLearningPreferences(
    scope: Pick<LocalWorkspace['languageProfile'], 'id' | 'ownerId'>,
    input: LearningPreferencesInput,
  ): Promise<ResultState<LocalWorkspace['languageProfile']>>;
}
