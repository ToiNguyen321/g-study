import { StyleSheet, UnistylesRuntime } from 'react-native-unistyles';

import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import { themes } from '@/styles/theme';

const breakpoints = {
  phone: 0,
  tablet: themes.light.dimensions.tabletBreakpoint,
};

declare module 'react-native-unistyles' {
  export interface UnistylesThemes {
    light: typeof themes.light;
    dark: typeof themes.dark;
  }

  export interface UnistylesBreakpoints {
    phone: number;
    tablet: number;
  }
}

StyleSheet.configure({
  themes,
  breakpoints,
  settings: { adaptiveThemes: true, nativeBreakpointsMode: 'points' },
});

/** Applies the stored mode and lets Unistyles track the system when needed. */
export function applyThemeMode(mode: ThemeMode) {
  if (mode === 'system') {
    if (!UnistylesRuntime.hasAdaptiveThemes) {
      UnistylesRuntime.setAdaptiveThemes(true);
    }
    return;
  }

  if (UnistylesRuntime.hasAdaptiveThemes) {
    UnistylesRuntime.setAdaptiveThemes(false);
  }
  if (UnistylesRuntime.themeName !== mode) {
    UnistylesRuntime.setTheme(mode);
  }
}
