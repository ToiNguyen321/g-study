import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { useUnistyles } from 'react-native-unistyles';

import { useOptionalLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { offlineTranslationModels } from '@/di/offline-translation';
import { pronunciationResources } from '@/di/pronunciation';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { StudyWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import type { TranslationKey } from '@/locales/i18n';
import { useThemePreferenceState } from '@/styles/theme-provider';
import { remoteUpdatesEnabled } from '@/presentation/features/remote-updates/use-updates';

export const appearanceLabels = {
  system: 'settings.appearance.system',
  light: 'settings.appearance.light',
  dark: 'settings.appearance.dark',
} satisfies Record<ThemeMode, TranslationKey>;

export function useSettingsViewModel() {
  const { rt } = useUnistyles();
  const navigation = useContext(NavigationContext);
  const workspace = useOptionalLocalWorkspace();
  const languageProfile = workspace?.languageProfile;
  const preference = useThemePreferenceState();

  const pendingWidget = useRef(false);
  const [widgetPrivacy, setWidgetPrivacy] =
    useState<StudyWidgetPrivacyState | null>(null);
  const [savingWidget, setSavingWidget] = useState(false);
  const [widgetError, setWidgetError] = useState(false);
  const settings = workspace?.settings;
  const profile = workspace?.profile;

  useEffect(() => {
    if (
      !profile ||
      !languageProfile ||
      !settings ||
      typeof localApp.widgets !== 'function'
    ) {
      return;
    }
    let active = true;
    localApp
      .widgets(
        { ownerId: profile.id, languageProfileId: languageProfile.id },
        settings.uiLocale,
      )
      .readPrivacy()
      .then(state => {
        if (active) setWidgetPrivacy(state);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile, languageProfile, settings]);

  const systemAppearanceKey: TranslationKey =
    rt.themeName === 'dark'
      ? 'settings.appearance.systemDark'
      : 'settings.appearance.systemLight';

  async function selectLiveActivity(enabled: boolean) {
    if (!profile || !languageProfile || !settings || pendingWidget.current) {
      return;
    }
    pendingWidget.current = true;
    setSavingWidget(true);
    setWidgetError(false);
    try {
      const next = await localApp
        .widgets(
          { ownerId: profile.id, languageProfileId: languageProfile.id },
          settings.uiLocale,
        )
        .setLiveActivity(enabled);
      if (next) setWidgetPrivacy(next);
      else setWidgetError(true);
    } finally {
      pendingWidget.current = false;
      setSavingWidget(false);
    }
  }

  async function selectLockContent(enabled: boolean, reconfirmOnly = false) {
    if (!profile || !languageProfile || !settings || pendingWidget.current) {
      return;
    }
    pendingWidget.current = true;
    setSavingWidget(true);
    setWidgetError(false);
    try {
      const next = await localApp
        .widgets(
          { ownerId: profile.id, languageProfileId: languageProfile.id },
          settings.uiLocale,
        )
        .setLockContent(enabled, reconfirmOnly);
      if (next) setWidgetPrivacy(next);
      else setWidgetError(true);
    } finally {
      pendingWidget.current = false;
      setSavingWidget(false);
    }
  }

  return {
    offlineTranslationAvailable: offlineTranslationModels.available,
    pronunciationAvailable: pronunciationResources.nativeAvailable,
    openOfflinePronunciation: () =>
      navigation?.navigate('OfflinePronunciation'),
    openOfflineTranslation: () => navigation?.navigate('OfflineTranslation'),
    openLearningContent: () =>
      navigation?.navigate(
        remoteUpdatesEnabled ? 'LearningDownloads' : 'Catalog',
      ),
    preference,
    systemAppearanceKey,
    languageProfile,
    openLearningLevel: () => navigation?.navigate('LearningLevel'),
    openStudyGoal: () => navigation?.navigate('StudyTimeGoal'),
    openLearningPreferences: () => navigation?.navigate('LearningSettings'),
    widgetPrivacy,
    savingWidget,
    widgetError,
    selectLiveActivity,
    selectLockContent,
    hasWorkspace: workspace !== null,
    openBackup: () => navigation?.navigate('BackupRestore'),
    openUserDataDeletion: () => navigation?.navigate('UserDataDeletion'),
    openOfflineAudio: () => navigation?.navigate('OfflineVoice'),
    openOfflineDictionary: () => navigation?.navigate('OfflineDictionary'),
    openReminders: () => navigation?.navigate('StudyReminders'),
  };
}
