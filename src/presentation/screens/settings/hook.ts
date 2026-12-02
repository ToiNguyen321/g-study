import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { TranslationKey } from '@/locales/i18n';
import { useUnistyles } from 'react-native-unistyles';

import { useThemePreferenceState } from '@/styles/theme-provider';

export const appearanceLabels = {
  system: 'settings.appearance.system',
  light: 'settings.appearance.light',
  dark: 'settings.appearance.dark',
} satisfies Record<ThemeMode, TranslationKey>;

export function useSettingsViewModel() {
  const { rt } = useUnistyles();
  const preference = useThemePreferenceState();
  const systemAppearanceKey: TranslationKey =
    rt.themeName === 'dark'
      ? 'settings.appearance.systemDark'
      : 'settings.appearance.systemLight';

  return { preference, systemAppearanceKey };
}
