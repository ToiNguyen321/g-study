import type { NavigationContainerRef } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { reminderCatalogChanges } from '@/domain/reminders/catalog-state';
import { subscribeStudyProgress } from '@/domain/analytics/progress-events';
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
  const [initialTapSettled, setInitialTapSettled] = useState(false);
  useEffect(() => {
    let active = true;
    setInitialTapSettled(false);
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
        if (typeof target === 'string' || target.target === 'today') {
          navigation.navigate('Tabs', { screen: 'Home' });
          if (target === 'today') showToast('reminders.unavailableTarget');
        } else if (target.target === 'review') navigation.navigate('Review');
        else if (target.materialId && target.segmentId) {
          const params = {
            materialId: target.materialId,
            segmentId: target.segmentId,
          };
          if (target.target === 'translation')
            navigation.navigate('Translation', {
              ...params,
              direction: 'forward',
            });
          else if (target.target === 'speaking')
            navigation.navigate('Recording', params);
          else navigation.navigate('Listening', { ...params, mode: 'listen' });
        }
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
    void notificationEvents.start().then(async () => {
      if (active) {
        const error = notificationEvents.error();
        if (error) report(error, true);
        await openTap();
        if (active) {
          setInitialTapSettled(true);
          refresh();
        }
      }
    });
    // Reconcile committed activity changes and catalog activation, without polling or treating navigation as learning.
    let queued = false;
    const onProgress = () => {
      if (queued || !active) return;
      queued = true;
      Promise.resolve().then(() => {
        queued = false;
        if (active) {
          void studyReminders
            .reconcile(scope, settings.uiLocale)
            .catch(cause => report(cause));
        }
      });
    };
    const progress = subscribeStudyProgress(onProgress);
    const catalog = reminderCatalogChanges.subscribe(onProgress);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
      progress();
      catalog();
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
  return initialTapSettled;
}
