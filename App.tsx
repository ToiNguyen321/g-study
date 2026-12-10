import { ReminderNavigationReady } from '@/presentation/features/study-reminders/use-home-permission';
import { UserDataDeletionProvider } from '@/app/user-data-deletion-provider';
import { AppBuildInfoContext } from '@/app/app-build-info';
import type { AppBuildInfo } from '@/app/app-build-info';
import { studyActivity } from '@/di/study-activity';
import { useStudyTrackingLifecycle } from '@/presentation/features/analytics/use-study-tracking';
import { useNavigationContainerRef } from '@react-navigation/native';
import { applyThemeMode } from '@/styles/unistyles';

import { useLayoutEffect, useRef, useState } from 'react';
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
import { offlineInference } from '@/infrastructure/offline-ai/inference';
import { OverlayProvider } from '@/presentation/components/overlay-host';
import { AppNavigation } from '@/presentation/navigation/app-navigation';
import { OnboardingScreen } from '@/presentation/screens/onboarding';
import { useStudyReminders } from '@/presentation/navigation/use-study-reminders';
import { useStudyDeepLinkAndWidgets } from '@/presentation/navigation/use-study-deep-link';
import { ThemePreferenceProvider } from '@/styles/theme-provider';
import { UnsupportedProfileScreen } from '@/presentation/screens/unsupported-profile';
import { useUpdateLifecycle } from '@/presentation/features/remote-updates/use-updates';
import { useStartupUpdateToast } from '@/presentation/features/remote-updates/use-startup-toast';
import { RequiredUpdateGate } from '@/presentation/features/remote-updates/required-update';

function ThemedStatusBar() {
  const { rt } = useUnistyles();
  return (
    <StatusBar
      barStyle={rt.themeName === 'dark' ? 'light-content' : 'dark-content'}
    />
  );
}

function ThemedNavigation() {
  useStudyTrackingLifecycle();
  const { rt } = useUnistyles();
  const { settings } = useLocalWorkspace();
  const navigationRef = useNavigationContainerRef();
  const [navReady, setNavReady] = useState(false);
  const consumed = useRef(false);
  const [onboardingTargetSettled, setOnboardingTargetSettled] = useState(
    !settings.onboardingMaterialId,
  );
  const linksSettled = useStudyDeepLinkAndWidgets(navigationRef, navReady);
  const remindersSettled = useStudyReminders(navigationRef, navReady);
  useStartupUpdateToast(navigationRef, navReady);
  return (
    <ReminderNavigationReady.Provider
      value={
        navReady && linksSettled && remindersSettled && onboardingTargetSettled
      }
    >
      <AppNavigation
        ref={
          navigationRef as unknown as ComponentProps<
            typeof AppNavigation
          >['ref']
        }
        theme={navigationThemes[rt.themeName ?? 'light']}
        onReady={() => {
          setNavReady(true);
          if (!consumed.current && settings.onboardingMaterialId) {
            consumed.current = true;
            localApp
              .consumeOnboardingTarget(settings)
              .then(result => {
                if (
                  result.kind === 'right' &&
                  result.value &&
                  navigationRef.isReady()
                )
                  navigationRef.navigate('Reader', {
                    materialId: result.value,
                    sampleHint: true,
                  });
              })
              .catch(() => {})
              .finally(() => setOnboardingTargetSettled(true));
          }
        }}
      />
    </ReminderNavigationReady.Provider>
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
  useUpdateLifecycle();
  const { profile, settings, languageProfile } = useLocalWorkspace();
  const preference = useThemePreference(settings.themeMode, mode =>
    localApp.setThemeMode(settings, mode),
  );
  const [themeReady, setThemeReady] = useState(false);

  useLayoutEffect(
    () => offlineInference.cancel,
    [profile.id, languageProfile.id],
  );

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
      <RequiredUpdateGate>
        <OverlayProvider onBlockingChange={studyActivity.block}>
          {languageProfile.targetLanguage !== 'en' ||
          languageProfile.explanationLanguage !== 'vi' ? (
            <UnsupportedProfileScreen />
          ) : settings.onboardingCompleted ? (
            <ThemedNavigation />
          ) : (
            <OnboardingScreen />
          )}
        </OverlayProvider>
      </RequiredUpdateGate>
    </ThemePreferenceProvider>
  );
}

function App({ buildInfo }: { buildInfo?: AppBuildInfo }) {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <UserDataDeletionProvider>
        <LocalWorkspaceProvider
          initialize={localApp.initialize}
          recoverInvalidWorkspace={localApp.recoverInvalidWorkspace}
          renderFallback={content => (
            <StartupAppearance>{content}</StartupAppearance>
          )}
        >
          <AppBuildInfoContext.Provider value={buildInfo}>
            <ReadyApp />
          </AppBuildInfoContext.Provider>
        </LocalWorkspaceProvider>
      </UserDataDeletionProvider>
    </SafeAreaProvider>
  );
}

export default App;
