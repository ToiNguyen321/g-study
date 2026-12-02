import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { useUnistyles } from 'react-native-unistyles';

import {
  useLocalWorkspaceActions,
  useOptionalLocalWorkspace,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import {
  sampleAudioDefaultVoice,
  sampleAudioVoices,
} from '@/domain/entities/audio/sample-audio';
import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import type { TranslationKey } from '@/locales/i18n';
import { useThemePreferenceState } from '@/styles/theme-provider';

export const supportedLocales = ['en-US', 'en-GB'] as const;
export const supportedVoices = sampleAudioVoices;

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
  const { updateLanguageProfile } = useLocalWorkspaceActions();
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

  useEffect(() => {
    if (!languageProfile) return;
    setGoalInput(String(languageProfile.dailyReviewGoal));
    setLocale(languageProfile.locale);
    setVoice(languageProfile.preferredVoice ?? sampleAudioDefaultVoice);
  }, [
    languageProfile,
    languageProfile?.dailyReviewGoal,
    languageProfile?.locale,
    languageProfile?.preferredVoice,
  ]);

  const systemAppearanceKey: TranslationKey =
    rt.themeName === 'dark'
      ? 'settings.appearance.systemDark'
      : 'settings.appearance.systemLight';

  async function saveLearning() {
    if (pending.current || !languageProfile) return;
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
    } finally {
      pending.current = false;
      setSavingLearning(false);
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
    hasWorkspace: workspace !== null,
    canGoBack: Boolean(navigation?.canGoBack()),
    openBackup: () => navigation?.navigate('BackupRestore'),
    goBack: () => navigation?.goBack(),
  };
}
