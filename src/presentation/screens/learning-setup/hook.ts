import { useIsFocused, useNavigation, usePreventRemove } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type {
  LearningGoal,
  LearningSetupDraft,
  LearningSetupPreferences,
} from '@/domain/entities/local-profile/learning-setup';
import { resolveLearningLanguage } from '@/domain/services/language-capabilities';
import { setUiLocale, translate } from '@/locales/i18n';

/** Owns the setup draft and serializes writes before the final atomic commit. */
export function useLearningSetupViewModel(required: boolean) {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  const navigation = useNavigation();
  const focused = useIsFocused();
  const [draft, setDraft] = useState<LearningSetupDraft | null>(null);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(true);
  const savingRef = useRef(false);
  const completed = useRef(false);
  const originalUiLocale = useRef<'vi' | 'en'>(
    settings.uiLocale === 'vi' ? 'vi' : 'en',
  );
  const queue = useRef<Promise<boolean>>(Promise.resolve(true));
  useEffect(() => { if (focused) completed.current = false; }, [focused]);
  usePreventRemove(required, () => {
    if (draft && draft.step > 0 && !savingRef.current)
      setStep((draft.step - 1) as LearningSetupDraft['step']);
  });
  useEffect(() => {
    mounted.current = true;
    setError(false);
    Promise.all([
      localApp.readLearningSetup(profile.id, languageProfile.id),
      localApp.readLearningSetupDraft(profile.id, languageProfile.id),
    ]).then(([preferences, saved]) => {
      if (!mounted.current) return;
      if (preferences.kind === 'left' || saved.kind === 'left') {
        setError(true);
        return;
      }
      const next: LearningSetupDraft = saved.value ?? {
        version: 1,
        profileId: languageProfile.id,
        step: 0,
        preferences: preferences.value,
        primaryLanguage: settings.primaryLanguage === 'en' ? 'en' : 'vi',
        explanationExplicit: !required,
        uiLocale: originalUiLocale.current,
        uiLocaleExplicit: false,
      };
      setDraft(next);
      if (next.uiLocale) setUiLocale(next.uiLocale);
    });
    return () => {
      mounted.current = false;
    };
  }, [
    profile.id,
    languageProfile.id,
    attempt,
    required,
    settings.primaryLanguage,
  ]);
  useEffect(
    () => () => {
      if (!completed.current) setUiLocale(originalUiLocale.current);
    },
    [],
  );

  const primaryLanguage =
    draft?.primaryLanguage ?? (settings.primaryLanguage === 'en' ? 'en' : 'vi');
  const normalizedTarget =
    resolveLearningLanguage(languageProfile.targetLanguage)?.language ??
    languageProfile.targetLanguage;
  const explanationExplicit = draft?.explanationExplicit ?? !required;
  const pairValid = primaryLanguage !== normalizedTarget || explanationExplicit;

  function update(next: LearningSetupDraft) {
    if (savingRef.current) return;
    setDraft(next);
    queue.current = queue.current
      .catch(() => false)
      .then(async () => {
        const result = await localApp.saveLearningSetupDraft(profile.id, next);
        if (mounted.current) setError(result.kind === 'left');
        return result.kind === 'right';
      });
  }
  function setStep(step: LearningSetupDraft['step']) {
    if (step === 3 && !pairValid) {
      setError(true);
      return;
    }
    if (draft) update({ ...draft, step });
  }
  function setPrimaryLanguage(primary: 'vi' | 'en') {
    if (!draft) return;
    const locale =
      required && !draft.uiLocaleExplicit ? primary : draft.uiLocale;
    if (locale) setUiLocale(locale);
    setError(false);
    update({
      ...draft,
      primaryLanguage: primary,
      explanationExplicit,
      uiLocale: locale,
    });
  }
  function selectExplanation() {
    if (draft) {
      setError(false);
      update({ ...draft, explanationExplicit: true });
    }
  }
  function selectUiLanguage(locale: 'vi' | 'en') {
    if (draft) {
      setUiLocale(locale);
      update({ ...draft, uiLocale: locale, uiLocaleExplicit: true });
    }
  }
  function setPreferences(preferences: LearningSetupPreferences) {
    if (draft) update({ ...draft, preferences });
  }
  function toggleGoal(goal: LearningGoal) {
    if (!draft) return;
    const { preferences } = draft;
    const goals = preferences.goals.includes(goal)
      ? preferences.goals.filter(item => item !== goal)
      : [...preferences.goals, goal];
    setPreferences({ ...preferences, goals });
  }
  async function finish() {
    if (!draft || savingRef.current || !pairValid) return;
    savingRef.current = true;
    setSaving(true);
    let saved = await queue.current.catch(() => false);
    if (!saved) {
      const retry = await localApp.saveLearningSetupDraft(profile.id, draft);
      saved = retry.kind === 'right';
    }
    if (!saved) {
      savingRef.current = false;
      if (mounted.current) {
        setSaving(false);
        setError(true);
      }
      return;
    }
    const result = await localApp.completeLearningSetup(profile.id, draft);
    if (!mounted.current) return;
    if (result.kind === 'left') {
      savingRef.current = false;
      setSaving(false);
      setError(true);
    } else {
      completed.current = true;
      const reloaded = await reloadWorkspace();
      if (reloaded.kind === 'left' && mounted.current) {
        savingRef.current = false;
        setSaving(false);
        setError(true);
      } else if (!required && mounted.current)
        navigation.navigate('Tabs', { screen: 'Home' });
    }
  }
  function requestDiscard() {
    if (savingRef.current) return;
    Alert.alert(translate('setup.discardTitle'), translate('setup.discardMessage'), [
      { text: translate('profiles.cancel'), style: 'cancel' },
      { text: translate('profiles.discard'), style: 'destructive', onPress: () => {
        savingRef.current = true;
        setSaving(true);
        queue.current.catch(() => false).then(() => localApp.discardLearningSetupDraft(profile.id, languageProfile.id, true)).then(result => {
          savingRef.current = false;
          if (!mounted.current) return;
          setSaving(false);
          if (result.kind === 'left') { setError(true); return; }
          setUiLocale(originalUiLocale.current);
          setDraft(null);
          setAttempt(value => value + 1);
        }).catch(() => { savingRef.current = false; if (mounted.current) { setSaving(false); setError(true); } });
      } },
    ]);
  }
  return {
    draft,
    error,
    saving,
    target: languageProfile.targetLanguage,
    explanation: languageProfile.explanationLanguage,
    primaryLanguage,
    pairValid,
    explanationExplicit,
    uiLocale: draft?.uiLocale ?? originalUiLocale.current,
    setPrimaryLanguage,
    selectExplanation,
    selectUiLanguage,
    setStep,
    setPreferences,
    toggleGoal,
    finish,
    requestDiscard,
    retry: () => setAttempt(value => value + 1),
    goBack: () => {
      if (savingRef.current) return;
      if (draft && draft.step > 0)
        setStep((draft.step - 1) as LearningSetupDraft['step']);
      else if (!required) navigation.goBack();
    },
    restoreBackup: () => { completed.current = true; navigation.navigate('BackupRestore'); },
  };
}
