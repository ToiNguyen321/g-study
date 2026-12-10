import type { NavigationContainerRef } from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { parseStudyDeepLink } from '@/presentation/navigation/deep-link';

/**
 * Coordinates Study Widget projection refreshes and allowlisted `gstudy://` deep links
 * after workspace hydration without auto-playing audio.
 */
export function useStudyDeepLinkAndWidgets(
  navigationRef: NavigationContainerRef<ReactNavigation.RootParamList>,
  navigationReady: boolean,
) {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { showToast } = useOverlays();
  const lastHandled = useRef<{ url: string; at: number } | null>(null);
  const requestSeq = useRef(0);
  const [initialSettled, setInitialSettled] = useState(false);
  const [routing, setRouting] = useState(false);
  const routingCount = useRef(0);
  const pendingUrl = useRef<string | null>(null);

  const handleUrl = useCallback(
    async (rawUrl: string) => {
      routingCount.current++;
      setRouting(true);
      try {
        const target = parseStudyDeepLink(rawUrl);
        if (!target) {
          showToast('deepLink.unavailable', { tone: 'info' });
          return;
        }

        if (!navigationReady || !navigationRef.isReady()) {
          pendingUrl.current = rawUrl;
          return;
        }

        const nowMs = Date.now();
        if (
          lastHandled.current &&
          lastHandled.current.url === rawUrl &&
          nowMs - lastHandled.current.at < 1000
        ) {
          return;
        }
        lastHandled.current = { url: rawUrl, at: nowMs };

        const scope = {
          ownerId: profile.id,
          languageProfileId: languageProfile.id,
        };
        const seq = ++requestSeq.current;
        if (
          (target.kind === 'reader' || target.kind === 'vocabulary') &&
          target.profileId &&
          target.profileId !== profile.id
        ) {
          navigationRef.navigate('Tabs', { screen: 'Home' });
          showToast('deepLink.unavailable', { tone: 'info' });
          return;
        }

        if (target.kind === 'today') {
          navigationRef.navigate('Tabs', { screen: 'Home' });
          return;
        }
        if (target.kind === 'library') {
          navigationRef.navigate('Tabs', { screen: 'Library' });
          return;
        }
        if (target.kind === 'review') {
          navigationRef.navigate('Review');
          return;
        }
        if (target.kind === 'vocabulary') {
          if (!target.vocabularyId) {
            navigationRef.navigate('Tabs', { screen: 'Vocabulary' });
            return;
          }
          const word = await localApp
            .vocabulary(scope, languageProfile.explanationLanguage)
            .get(target.vocabularyId);
          if (seq !== requestSeq.current) return;
          if (word.kind === 'right' && !word.value.archived) {
            navigationRef.navigate('WordDetail', {
              vocabularyId: word.value.id,
            });
          } else {
            navigationRef.navigate('Tabs', { screen: 'Vocabulary' });
            showToast('deepLink.unavailable', { tone: 'info' });
          }
          return;
        }

        // target.kind === 'reader'
        const currentRoute = navigationRef.getCurrentRoute();
        const currentParams = currentRoute?.params as
          | { materialId?: string }
          | undefined;
        const doc = await localApp.reader(scope).read(target.materialId);
        if (seq !== requestSeq.current) return;
        if (doc.kind === 'left') {
          navigationRef.navigate('Tabs', { screen: 'Library' });
          showToast('deepLink.unavailable', { tone: 'info' });
          return;
        }
        if (
          currentRoute?.name === 'Reader' &&
          currentParams?.materialId === target.materialId
        ) {
          if (
            target.contentVersion !== undefined &&
            target.contentVersion !== doc.value.contentVersion
          ) {
            showToast('reader.versionUpdatedNotice', { tone: 'info' });
          }
          return;
        }
        navigationRef.navigate('Reader', {
          materialId: target.materialId,
          versionUpdatedNotice:
            target.contentVersion !== undefined &&
            target.contentVersion !== doc.value.contentVersion,
        });
      } finally {
        routingCount.current--;
        setRouting(routingCount.current > 0);
      }
    },
    [
      navigationReady,
      navigationRef,
      profile.id,
      languageProfile.explanationLanguage,
      languageProfile.id,
      showToast,
    ],
  );

  useEffect(() => {
    if (typeof localApp.widgets !== 'function') return;
    const widgetService = localApp.widgets(
      { ownerId: profile.id, languageProfileId: languageProfile.id },
      settings.uiLocale,
    );
    widgetService.publishSnapshot().catch(() => {});
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active' || next === 'background') {
        widgetService.publishSnapshot().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [profile.id, languageProfile.id, settings.uiLocale]);

  useEffect(() => {
    if (!navigationReady) return;
    if (pendingUrl.current) {
      const queued = pendingUrl.current;
      pendingUrl.current = null;
      handleUrl(queued).catch(() => {});
    }
  }, [navigationReady, handleUrl]);

  useEffect(() => {
    let active = true;
    setInitialSettled(false);
    Linking.getInitialURL()
      .then(async url => {
        if (active && url) await handleUrl(url);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setInitialSettled(true);
      });
    const sub = Linking.addEventListener('url', event => {
      handleUrl(event.url).catch(() => {});
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [handleUrl]);
  return initialSettled && !routing && !pendingUrl.current;
}
