import {
  useFocusEffect,
  useNavigation,
  usePreventRemove,
} from '@react-navigation/native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import {
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { sampleAudioDefaultVoice } from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';
import { geminiSample, personalGemini } from '@/di/personal-gemini';
import type { AiFailureCode } from '@/domain/entities/ai/ai';
import type { TranslationKey } from '@/locales/i18n';

const errors: Partial<Record<AiFailureCode, TranslationKey>> = {
  invalidInput: 'settings.gemini.error.key',
  unauthorized: 'settings.gemini.error.unauthorized',
  quota: 'settings.gemini.error.quota',
  offline: 'settings.gemini.error.offline',
  timeout: 'settings.gemini.error.timeout',
  storage: 'settings.gemini.error.storage',
  invalidResponse: 'settings.gemini.error.response',
};

type Operation = 'save' | 'test' | 'remove';

/** Owns Gemini key operations and a voice draft; voice-only saves stay local.
 * Secure-storage and profile writes are separate: if voice save fails after key
 * succeeds, retain that success and leave the voice draft available for retry.
 */
export function useGeminiSettingsViewModel() {
  const navigation = useNavigation();
  const { profile, languageProfile } = useLocalWorkspace();
  const { updateLanguageProfile } = useLocalWorkspaceActions();
  const savedVoice = languageProfile.preferredVoice ?? sampleAudioDefaultVoice;
  const [voice, setVoiceState] = useState(savedVoice);
  const [saved, setSaved] = useState(false);
  const [key, setKeyState] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [configured, setConfigured] = useState<boolean>();
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState<TranslationKey>();
  const [translation, setTranslation] = useState<string>();
  const running = useRef<
    { controller: AbortController; done: Promise<void> } | undefined
  >(undefined);
  const voiceChanged = voice !== savedVoice;
  useEffect(() => {
    setVoiceState(savedVoice);
  }, [savedVoice]);
  usePreventRemove(
    key.length > 0 || voiceChanged || busy !== undefined,
    ({ data }) => {
      Alert.alert(
        translate('settings.gemini.discardTitle'),
        translate('settings.gemini.discardDescription'),
        [
          { text: translate('common.continueEditing'), style: 'cancel' },
          {
            text: translate('library.editor.discard'),
            style: 'destructive',
            onPress: () => {
              running.current?.controller.abort();
              navigation.dispatch(data.action);
            },
          },
        ],
      );
    },
  );

  useFocusEffect(
    useCallback(() => {
      let focused = true;
      setConfigured(undefined);
      setError(undefined);
      setTranslation(undefined);
      async function load() {
        await running.current?.done;
        if (!focused) {
          return;
        }
        setBusy(undefined);
        const result = await personalGemini.configuration();
        if (!focused) {
          return;
        }
        if (result.kind === 'left') {
          setError(
            errors[result.error.code] ?? 'settings.gemini.error.unavailable',
          );
        } else {
          setConfigured(result.value !== null);
        }
      }
      load().catch(() => {
        if (focused) {
          setError('settings.gemini.error.unavailable');
        }
      });
      return () => {
        focused = false;
        running.current?.controller.abort();
        setKeyState('');
        setShowKey(false);
      };
    }, []),
  );

  function run(operation: Operation) {
    if (running.current) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(operation);
    setError(undefined);
    setTranslation(undefined);
    setSaved(false);

    async function execute() {
      if (operation === 'test') {
        const service = await personalGemini.service(profile.id);
        const result = await service?.generate(
          {
            task: 'translate',
            input: geminiSample,
          },
          { signal, consent: { discloseExternalProcessing: true } },
        );
        if (signal.aborted) {
          return;
        }
        if (result?.kind === 'right') {
          setTranslation(result.value.output.translatedText);
        } else {
          setError(
            errors[result?.error.code ?? 'unavailable'] ??
              'settings.gemini.error.unavailable',
          );
        }
        return;
      }
      if (operation === 'remove' || key.trim()) {
        const result =
          operation === 'save'
            ? await personalGemini.save(key, signal)
            : await personalGemini.remove();
        if (signal.aborted) return;
        if (result.kind === 'left') {
          setError(
            errors[result.error.code] ?? 'settings.gemini.error.unavailable',
          );
          return;
        }
        setKeyState('');
        setShowKey(false);
        setConfigured(operation === 'save');
      }
      if (operation === 'save' && voiceChanged && !signal.aborted) {
        const result = await localApp.updateLearningPreferences(
          { id: languageProfile.id, ownerId: languageProfile.ownerId },
          { preferredVoice: voice },
        );
        // A committed profile change stays authoritative even if Back canceled the UI job.
        if (result.kind === 'right') updateLanguageProfile(result.value);
        if (signal.aborted) return;
        if (result.kind === 'left') {
          setError('settings.gemini.voiceSaveError');
          return;
        }
      }
      if (operation === 'save' && !signal.aborted) setSaved(true);
    }

    const done = execute()
      .catch(() => {
        if (!signal.aborted) {
          setError('settings.gemini.error.unavailable');
        }
      })
      .finally(() => {
        running.current = undefined;
        if (!signal.aborted) {
          setBusy(undefined);
        }
      });
    running.current = { controller, done };
  }

  function setKey(next: string) {
    setKeyState(next);
    setError(undefined);
    setSaved(false);
  }

  return {
    busy,
    configured,
    error,
    key,
    run,
    setKey,
    showKey,
    toggleShowKey: () => setShowKey(value => !value),
    translation,
    voice,
    setVoice(value: string) {
      setVoiceState(value);
      setSaved(false);
      setError(undefined);
    },
    saved,
    canSave:
      configured !== undefined &&
      busy === undefined &&
      (key.trim().length > 0 || voiceChanged),
    goBack: () => navigation.goBack(),
  };
}
