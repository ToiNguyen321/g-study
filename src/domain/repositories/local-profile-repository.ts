import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';

export type LearningPreferencesInput = {
  dailyReviewGoal?: number;
  locale?: string;
  preferredVoice: string | null;
};

export interface LocalProfileRepository {
  /** Loads the existing local workspace or creates its default graph atomically. */
  initialize(): Promise<ResultState<LocalWorkspace>>;
  activateEnglishProfile(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
  ): Promise<ResultState<void>>;
  completeOnboarding(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    materialId?: string,
  ): Promise<ResultState<void>>;
  consumeOnboardingTarget(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
  ): Promise<ResultState<string | null>>;
  setThemeMode(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    mode: ThemeMode,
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
