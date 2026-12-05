import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { useUnistyles } from 'react-native-unistyles';

import {
  useLocalWorkspaceActions,
  useOptionalLocalWorkspace,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { StudyWidgetPrivacyState } from '@/domain/entities/widget/study-widget';
import type { TranslationKey } from '@/locales/i18n';
import { setUiLocale, useUiLocale } from '@/locales/i18n';
import { useThemePreferenceState } from '@/styles/theme-provider';

export const supportedLocales = ['en-US', 'en-GB'] as const;

export const appearanceLabels = {
  system: 'settings.appearance.system',
  light: 'settings.appearance.light',
  dark: 'settings.appearance.dark',
} satisfies Record<ThemeMode, TranslationKey>;

export function useSettingsViewModel() {
  useUiLocale();
  const { rt } = useUnistyles();
  const navigation = useContext(NavigationContext);
  const workspace = useOptionalLocalWorkspace();
  const languageProfile = workspace?.languageProfile;
  const { updateLanguageProfile, reloadWorkspace } = useLocalWorkspaceActions();
  const preference = useThemePreferenceState();

  const [goalInput, setGoalInput] = useState(
    String(languageProfile?.dailyReviewGoal ?? 10),
  );
  const [locale, setLocale] = useState(languageProfile?.locale ?? 'en-US');
  const [voice, setVoice] = useState(
    languageProfile?.preferredVoice ?? sampleAudioDefaultVoice,
  );
  const [savingLearning, setSavingLearning] = useState(false);
  const [goalError, setGoalError] = useState(false);
  const [learningSaveError, setLearningSaveError] = useState(false);
  const [learningSaved, setLearningSaved] = useState(false);
  const pending = useRef(false);
  const pendingAutoSave = useRef(false);
  const pendingWidget = useRef(false);
  const pendingUiLocale = useRef(false);
  const pendingPrimary = useRef(false);
  const [uiLocaleError, setUiLocaleError] = useState(false);
  const [primaryError, setPrimaryError] = useState(false);
  const [savingAutoSave, setSavingAutoSave] = useState(false);
  const [autoSaveError, setAutoSaveError] = useState(false);
  const [widgetPrivacy, setWidgetPrivacy] =
    useState<StudyWidgetPrivacyState | null>(null);
  const [savingWidget, setSavingWidget] = useState(false);
  const [widgetError, setWidgetError] = useState(false);
  const settings = workspace?.settings;
  const profile = workspace?.profile;
  const savedGoal = languageProfile?.dailyReviewGoal;
  const savedLocale = languageProfile?.locale;
  const savedVoice = languageProfile?.preferredVoice;
  async function selectUiLocale(next: 'vi' | 'en') {
    if (!settings || pendingUiLocale.current || settings.uiLocale === next)
      return;
    pendingUiLocale.current = true;
    const result = await localApp.setUiLocale(settings, next);
    if (result.kind === 'right') {
      setUiLocale(next);
      await reloadWorkspace();
      setUiLocaleError(false);
    } else setUiLocaleError(true);
    pendingUiLocale.current = false;
  }
  async function selectPrimaryLanguage(next: 'vi' | 'en') {
    if (
      !settings ||
      pendingPrimary.current ||
      settings.primaryLanguage === next
    )
      return;
    pendingPrimary.current = true;
    const result = await localApp.setPrimaryLanguage(settings, next);
    if (result.kind === 'right') {
      await reloadWorkspace();
      setPrimaryError(false);
    } else setPrimaryError(true);
    pendingPrimary.current = false;
  }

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

  useEffect(() => {
    if (savedGoal === undefined || savedLocale === undefined) return;
    setGoalInput(String(savedGoal));
    setLocale(savedLocale);
    setVoice(savedVoice ?? sampleAudioDefaultVoice);
  }, [savedGoal, savedLocale, savedVoice]);

  const systemAppearanceKey: TranslationKey =
    rt.themeName === 'dark'
      ? 'settings.appearance.systemDark'
      : 'settings.appearance.systemLight';

  async function saveLearning() {
    if (pending.current || pendingAutoSave.current || !languageProfile) return;
    const trimmed = goalInput.trim();
    const parsed = Number(trimmed);
    if (
      !/^\d+$/.test(trimmed) ||
      !Number.isSafeInteger(parsed) ||
      parsed < 1 ||
      parsed > 100
    ) {
      setGoalError(true);
      setLearningSaved(false);
      return;
    }

    pending.current = true;
    setSavingLearning(true);
    setGoalError(false);
    setLearningSaveError(false);
    setLearningSaved(false);
    try {
      const result = await localApp.updateLearningPreferences(
        { id: languageProfile.id, ownerId: languageProfile.ownerId },
        {
          dailyReviewGoal: parsed,
          locale,
          preferredVoice: voice,
        },
      );
      if (result.kind === 'left') {
        setLearningSaveError(true);
        return;
      }
      updateLanguageProfile(result.value);
      setLearningSaved(true);
      if (profile && settings && typeof localApp.widgets === 'function') {
        localApp
          .widgets(
            { ownerId: profile.id, languageProfileId: languageProfile.id },
            settings.uiLocale,
          )
          .publishSnapshot()
          .catch(() => {});
      }
    } finally {
      pending.current = false;
      setSavingLearning(false);
    }
  }

  async function selectAutoSaveHighlightedVocabulary(enabled: boolean) {
    if (
      !settings ||
      pending.current ||
      pendingAutoSave.current ||
      enabled === settings.autoSaveHighlightedVocabulary
    )
      return;
    pendingAutoSave.current = true;
    setSavingAutoSave(true);
    setAutoSaveError(false);
    try {
      const saved = await localApp.setAutoSaveHighlightedVocabulary(
        settings,
        enabled,
      );
      setAutoSaveError(
        saved.kind === 'left' || (await reloadWorkspace()).kind === 'left',
      );
    } finally {
      pendingAutoSave.current = false;
      setSavingAutoSave(false);
    }
  }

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
    preference,
    systemAppearanceKey,
    goalInput,
    setGoalInput: (value: string) => {
      setGoalInput(value);
      setGoalError(false);
      setLearningSaved(false);
    },
    locale,
    setLocale: (value: string) => {
      setLocale(value);
      setLearningSaved(false);
    },
    voice,
    setVoice: (value: string) => {
      setVoice(value);
      setLearningSaved(false);
    },
    savingLearning,
    goalError,
    learningSaveError,
    learningSaved,
    saveLearning,
    autoSaveHighlightedVocabulary: settings?.autoSaveHighlightedVocabulary,
    selectAutoSaveHighlightedVocabulary,
    savingAutoSave,
    autoSaveError,
    widgetPrivacy,
    savingWidget,
    widgetError,
    selectLiveActivity,
    selectLockContent,
    hasWorkspace: workspace !== null,
    uiLocale: settings?.uiLocale,
    uiLocaleError,
    selectUiLocale,
    primaryLanguage: settings?.primaryLanguage ?? 'vi',
    primaryError,
    selectPrimaryLanguage,
    canGoBack: Boolean(navigation?.canGoBack()),
    openBackup: () => navigation?.navigate('BackupRestore'),
    openOfflineAudio: () => navigation?.navigate('OfflineVoice'),
    goBack: () => navigation?.goBack(),
  };
}
