import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { useUnistyles } from 'react-native-unistyles';

import { isGeminiAvailable } from '@/app/feature-flags';
import { useOptionalLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { personalGemini } from '@/di/personal-gemini';
import { offlineTranslationModels } from '@/di/offline-translation';
import { pronunciationResources } from '@/di/pronunciation';
import { translate } from '@/locales/i18n';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { StudyWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import type { TranslationKey } from '@/locales/i18n';
import { useThemePreferenceState } from '@/styles/theme-provider';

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

  const [geminiConfigured, setGeminiConfigured] = useState<boolean>();
  const [geminiReadError, setGeminiReadError] = useState(false);
  const pendingWidget = useRef(false);
  const [widgetPrivacy, setWidgetPrivacy] =
    useState<StudyWidgetPrivacyState | null>(null);
  const [savingWidget, setSavingWidget] = useState(false);
  const [widgetError, setWidgetError] = useState(false);
  const settings = workspace?.settings;
  const profile = workspace?.profile;
  const savedVoice = languageProfile?.preferredVoice;

  // Refresh metadata on return from Gemini; the Settings summary never reads the key.
  useEffect(() => {
    if (!isGeminiAvailable() || !profile?.id) return;
    let active = true;
    function refresh() {
      setGeminiConfigured(undefined);
      setGeminiReadError(false);
      personalGemini
        .configuration()
        .then(result => {
          if (!active) return;
          if (result.kind === 'right')
            setGeminiConfigured(result.value !== null);
          else setGeminiReadError(true);
        })
        .catch(() => {
          if (active) setGeminiReadError(true);
        });
    }
    if (!navigation || navigation.isFocused()) refresh();
    const unsubscribe = navigation?.addListener('focus', refresh);
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [navigation, profile?.id]);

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
    openLearningContent: () => navigation?.navigate('Catalog'),
    preference,
    systemAppearanceKey,
    languageProfile,
    openLearningLevel: () => navigation?.navigate('LearningLevel'),
    openStudyGoal: () => navigation?.navigate('StudyTimeGoal'),
    openLearningPreferences: () => navigation?.navigate('LearningSettings'),
    geminiDescription: `${translate(
      geminiReadError
        ? 'settings.gemini.statusUnknown'
        : geminiConfigured === undefined
        ? 'settings.gemini.checking'
        : geminiConfigured
        ? 'settings.gemini.configured'
        : 'settings.gemini.unconfigured',
    )} · ${translate('settings.learning.voice')}: ${
      savedVoice ?? sampleAudioDefaultVoice
    }`,
    widgetPrivacy,
    savingWidget,
    widgetError,
    selectLiveActivity,
    selectLockContent,
    hasWorkspace: workspace !== null,
    openBackup: () => navigation?.navigate('BackupRestore'),
    openOfflineAudio: () => navigation?.navigate('OfflineVoice'),
    openOfflineDictionary: () => navigation?.navigate('OfflineDictionary'),
    openGemini: () => navigation?.navigate('GeminiSettings'),
    openReminders: () => navigation?.navigate('StudyReminders'),
  };
}
