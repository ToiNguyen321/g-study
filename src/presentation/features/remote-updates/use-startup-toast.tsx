import type { NavigationContainerRef } from '@react-navigation/native';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppBuildInfo } from '@/app/app-build-info';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import {
  availableAppUpdate,
  buildAppNotice,
} from '@/domain/remote-updates/notices';
import { translate } from '@/locales/i18n';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';
import { openUpdateDestination } from './destination';
import { AppUpdatePrompt } from './app-update-prompt';
import { StartupUpdateToast } from './startup-toast';
import { remoteUpdatesEnabled } from './use-updates';
import { noticeIcons } from './notice-appearance';

/** Presents an optional app popup in all builds, or the DEV content toast after startup. SQLite claims survive restarts independently of read state. */
export function useStartupUpdateToast(
  navigation: NavigationContainerRef<ReactNavigation.RootParamList>,
  ready: boolean,
) {
  const { settings, profile, languageProfile } = useLocalWorkspace();
  const build = useAppBuildInfo();
  const { showToast, showPopup } = useOverlays();
  useEffect(() => {
    if (!ready) return;
    let alive = true,
      busy = false,
      presented = false;
    let handle: OverlayHandle | undefined;
    const checker = localApp.remoteUpdates();
    const repository = localApp.updateNotices();
    const valid = () =>
      alive && AppState.currentState === 'active' && navigation.isReady();
    const present = async () => {
      if (!valid() || busy || presented) return;
      busy = true;
      try {
        await checker.checkAtStartup();
        const snapshot = checker.getSnapshot();
        if (!valid() || snapshot.online === false) return;
        if (snapshot.error || !snapshot.cache) {
          presented = true;
          return;
        }
        const release = availableAppUpdate(
          snapshot.manifest,
          Platform.OS,
          build,
        );
        const appNotice = release
          ? buildAppNotice(Platform.OS, release, snapshot.cache.lastSuccess)
          : null;
        const storeUrl = release?.storeUrl;
        if (release && storeUrl && appNotice) {
          const claims = await repository.claimPresentation(
            appNotice,
            valid,
            'app',
          );
          if (!valid()) return;
          if (claims.length) {
            presented = true;
            checker.notify();
            handle = showPopup(popup => (
              <AppUpdatePrompt
                version={release.latestVersion}
                url={storeUrl}
                onLater={popup.dismiss}
              />
            ));
            return;
          }
        }
        // Content rollout is independent of the app-version prompt. Its toast must not consume or overlap the app prompt.
        if (!remoteUpdatesEnabled) {
          presented = true;
          return;
        }
        const items = await repository.claimPresentation(
          appNotice,
          valid,
          'content',
        );
        if (!valid()) return;
        presented = true;
        if (!items.length) return;
        checker.notify();
        const kind = items.every(item => item.kind === items[0].kind)
          ? items[0].kind
          : null;
        const locale = settings.uiLocale === 'en' ? 'en' : 'vi';
        const message =
          items.length === 1
            ? items[0][locale].message
            : translate('updates.newNotices', locale).replace(
                '{count}',
                String(items.length),
              );
        handle = showToast(toast => (
          <StartupUpdateToast
            title={
              items.length === 1
                ? items[0][locale].title
                : translate('updates.toastTitle', locale)
            }
            message={message}
            icon={kind ? noticeIcons[kind] : 'bell'}
            onOpen={() => {
              toast.dismiss();
              if (!valid()) return;
              openUpdateDestination(navigation, kind);
            }}
          />
        ));
      } catch {
        // No error toast on startup: cached learning stays usable and Settings offers a manual retry.
      } finally {
        busy = false;
      }
    };
    present();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') present();
      else handle?.dismiss();
    });
    const unsubscribe = checker.subscribe(() => {
      if (!checker.getSnapshot().refreshing) present();
    });
    return () => {
      alive = false;
      subscription.remove();
      unsubscribe();
      handle?.dismiss();
    };
  }, [
    navigation,
    ready,
    showToast,
    showPopup,
    settings.uiLocale,
    build,
    profile.id,
    languageProfile.id,
  ]);
}
