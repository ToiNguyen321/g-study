import { useRef, useState } from 'react';
import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { useDiscardSettings } from './use-discard-settings';

export const supportedLocales = ['en-US', 'en-GB'] as const;

/** Review quota and English locale are saved together. Highlight auto-save applies independently. */
export function useLearningSettings() {
  const { profile, languageProfile, settings } = useLocalWorkspace();
  const { updateLanguageProfile, reloadWorkspace } = useLocalWorkspaceActions();
  const [draftGoal, setDraftGoal] = useState<string>();
  const [draftLocale, setDraftLocale] = useState<string>();
  const [operation, setOperation] = useState<'learning' | 'autoSave' | null>(
    null,
  );
  const [goalError, setGoalError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [autoSaveError, setAutoSaveError] = useState(false);
  const pending = useRef(false);

  const goal = draftGoal ?? String(languageProfile.dailyReviewGoal);
  const locale = draftLocale ?? languageProfile.locale;
  const dirty =
    goal !== String(languageProfile.dailyReviewGoal) ||
    locale !== languageProfile.locale;
  const back = useDiscardSettings(dirty, operation !== null);

  async function saveLearning() {
    if (pending.current || !dirty) return;
    const trimmed = goal.trim();
    const parsed = Number(trimmed);
    if (!/^\d+$/.test(trimmed) || parsed < 1 || parsed > 100) {
      setGoalError(true);
      return;
    }
    pending.current = true;
    setOperation('learning');
    setSaveError(false);
    try {
      const result = await localApp.updateLearningPreferences(
        { id: languageProfile.id, ownerId: languageProfile.ownerId },
        {
          dailyReviewGoal: parsed,
          locale,
          preferredVoice: languageProfile.preferredVoice,
        },
      );
      if (result.kind === 'left') {
        setSaveError(true);
        return;
      }
      updateLanguageProfile(result.value);
      setDraftGoal(undefined);
      setDraftLocale(undefined);
      setSaved(true);
      if (typeof localApp.widgets === 'function') {
        localApp
          .widgets(
            { ownerId: profile.id, languageProfileId: languageProfile.id },
            settings.uiLocale,
          )
          .publishSnapshot()
          .catch(() => {});
      }
    } catch {
      setSaveError(true);
    } finally {
      pending.current = false;
      setOperation(null);
    }
  }

  async function selectAutoSave(enabled: boolean) {
    if (pending.current || enabled === settings.autoSaveHighlightedVocabulary)
      return;
    pending.current = true;
    setOperation('autoSave');
    setAutoSaveError(false);
    try {
      const result = await localApp.setAutoSaveHighlightedVocabulary(
        settings,
        enabled,
      );
      setAutoSaveError(
        result.kind === 'left' || (await reloadWorkspace()).kind === 'left',
      );
    } catch {
      setAutoSaveError(true);
    } finally {
      pending.current = false;
      setOperation(null);
    }
  }

  return {
    goal,
    locale,
    setGoal(value: string) {
      setDraftGoal(value);
      setGoalError(false);
      setSaveError(false);
      setSaved(false);
    },
    setLocale(value: string) {
      setDraftLocale(value);
      setSaveError(false);
      setSaved(false);
    },
    dirty,
    operation,
    goalError,
    saveError,
    saved,
    saveLearning,
    autoSaveEnabled: settings.autoSaveHighlightedVocabulary,
    autoSaveError,
    selectAutoSave,
    back,
  };
}
