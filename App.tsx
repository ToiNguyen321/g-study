import { useNavigationContainerRef } from '@react-navigation/native';
import { applyThemeMode } from '@/styles/unistyles';

import { useLayoutEffect, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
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
import { useStudyDeepLinkAndWidgets } from '@/presentation/navigation/use-study-deep-link';
import { ThemePreferenceProvider } from '@/styles/theme-provider';
import { setUiLocale } from '@/locales/i18n';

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
  const { settings } = useLocalWorkspace();
  const navigationRef = useNavigationContainerRef();
  const [navReady, setNavReady] = useState(false);
  const setupRequired = settings.onboardingCompleted === false;
  useStudyDeepLinkAndWidgets(navigationRef, navReady && !setupRequired);
  return (
    <AppNavigation
      ref={
        navigationRef as unknown as ComponentProps<typeof AppNavigation>['ref']
      }
      theme={navigationThemes[rt.themeName ?? 'light']}
      onReady={() => {
        setNavReady(true);
        if (setupRequired)
          navigationRef.navigate('LearningSetup', { required: true });
      }}
    />
  );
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
  const { settings, languageProfile } = useLocalWorkspace();
  const preference = useThemePreference(settings.themeMode, mode =>
    localApp.setThemeMode(settings, mode),
  );
  const [themeReady, setThemeReady] = useState(false);
  useLayoutEffect(() => {
    setUiLocale(settings.uiLocale === 'vi' ? 'vi' : 'en');
  }, [settings.uiLocale]);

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
        <ThemedNavigation
          key={`${languageProfile.id}-${settings.onboardingCompleted}`}
        />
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
