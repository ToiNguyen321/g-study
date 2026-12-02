import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';

export interface LocalProfileRepository {
  /** Loads the existing local workspace or creates its default graph atomically. */
  initialize(): Promise<ResultState<LocalWorkspace>>;
  setThemeMode(
    scope: Pick<LocalWorkspace['settings'], 'id' | 'ownerId'>,
    mode: ThemeMode,
  ): Promise<ResultState<void>>;
}
