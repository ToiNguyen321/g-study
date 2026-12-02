import { DarkTheme, DefaultTheme } from '@react-navigation/native';
import type { Theme } from '@react-navigation/native';

import { themes } from '@/styles/theme';
import type { AppColorScheme } from '@/styles/theme';

/** Maps app tokens to the React Navigation theme contract. */
function createNavigationTheme(scheme: AppColorScheme): Theme {
  const { colors } = themes[scheme];

  return {
    ...(scheme === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      primary: colors.action.primary,
      background: colors.bg.screen,
      card: colors.bg.surface,
      text: colors.text.primary,
      border: colors.border.default,
      notification: colors.status.error,
    },
  };
}

export const navigationThemes = {
  light: createNavigationTheme('light'),
  dark: createNavigationTheme('dark'),
};
