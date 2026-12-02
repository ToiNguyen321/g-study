import { applyThemeMode } from '@/styles/unistyles';

import { useLayoutEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { StatusBar } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
} from 'react-native-safe-area-context';
import { useUnistyles } from 'react-native-unistyles';

import {
  LocalWorkspaceProvider,
  useLocalWorkspace,
} from '@/app/local-workspace-provider';
import { navigationThemes } from '@/app/navigation-theme';
import { useThemePreference } from '@/app/use-theme-preference';
import { localApp } from '@/di/local-app';
import { OverlayProvider } from '@/presentation/components/overlay-host';
import { AppNavigation } from '@/presentation/navigation/app-navigation';
import { ThemePreferenceProvider } from '@/styles/theme-provider';

function ThemedStatusBar() {
  const { rt } = useUnistyles();
  return (
    <StatusBar
      barStyle={rt.themeName === 'dark' ? 'light-content' : 'dark-content'}
    />
  );
}

function ThemedNavigation() {
  const { rt } = useUnistyles();
  return <AppNavigation theme={navigationThemes[rt.themeName ?? 'light']} />;
}

function StartupAppearance({ children }: { children: ReactNode }) {
  useLayoutEffect(() => applyThemeMode('system'), []);

  return (
    <>
      <ThemedStatusBar />
      {children}
    </>
  );
}

function ReadyApp() {
  const { settings } = useLocalWorkspace();
  const preference = useThemePreference(settings.themeMode, mode =>
    localApp.setThemeMode(settings, mode),
  );
  const [themeReady, setThemeReady] = useState(false);

  useLayoutEffect(() => {
    applyThemeMode(preference.mode);
    setThemeReady(true);
  }, [preference.mode]);

  if (!themeReady) {
    return null;
  }

  return (
    <ThemePreferenceProvider preference={preference}>
      <ThemedStatusBar />
      <OverlayProvider>
        <ThemedNavigation />
      </OverlayProvider>
    </ThemePreferenceProvider>
  );
}

function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <LocalWorkspaceProvider
        initialize={localApp.initialize}
        renderFallback={content => (
          <StartupAppearance>{content}</StartupAppearance>
        )}
      >
        <ReadyApp />
      </LocalWorkspaceProvider>
    </SafeAreaProvider>
  );
}

export default App;
