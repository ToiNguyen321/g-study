import type { NavigationContainerRef } from '@react-navigation/native';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { notificationEvents, studyReminders } from '@/di/study-reminders';
import { useOverlays } from '@/presentation/components/overlay-host/hook';

/** Hydration/foreground reconciliation and native tap routing. Never starts a review session, plays audio or records learning. */
export function useStudyReminders(
  navigation: NavigationContainerRef<ReactNavigation.RootParamList>,
  ready: boolean,
) {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { showToast } = useOverlays();
  useEffect(() => {
    let active = true;
    const scope = {
      ownerId: profile.id,
      languageProfileId: languageProfile.id,
    };
    let lastError: unknown = null;
    const report = (cause: unknown, tap = false) => {
      if (!active || cause === lastError) return;
      lastError = cause;
      showToast(tap ? 'reminders.tapError' : 'reminders.scheduleError', {
        tone: 'error',
      });
    };
    async function openTap() {
      if (!ready || !navigation.isReady()) return;
      try {
        const target = await studyReminders.consumeTap(
          scope,
          languageProfile.targetLanguage === 'en' &&
            languageProfile.explanationLanguage === 'vi',
        );
        if (!active || !navigation.isReady() || target === null) return;
        if (target === 'review') navigation.navigate('Review');
        else navigation.navigate('Tabs', { screen: 'Home' });
      } catch (cause) {
        report(cause, true);
      }
    }
    function refresh() {
      if (AppState.currentState !== 'active') return;
      void studyReminders
        .reconcile(scope, settings.uiLocale)
        .catch(cause => report(cause));
      void openTap();
    }
    const unsubscribe = notificationEvents.subscribeReminderTaps(() => {
      const error = notificationEvents.error();
      if (error) report(error, true);
      else void openTap();
    });
    void notificationEvents.start().then(() => {
      if (active) {
        const error = notificationEvents.error();
        if (error) report(error, true);
        refresh();
      }
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
      subscription.remove();
    };
  }, [
    profile.id,
    languageProfile.id,
    languageProfile.targetLanguage,
    languageProfile.explanationLanguage,
    settings.uiLocale,
    navigation,
    ready,
    showToast,
  ]);
}
