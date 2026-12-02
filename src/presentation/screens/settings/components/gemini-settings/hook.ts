import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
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

export function useGeminiSettingsViewModel() {
  const { profile } = useLocalWorkspace();
  const [key, setKeyState] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [configured, setConfigured] = useState<boolean>();
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState<TranslationKey>();
  const [translation, setTranslation] = useState<string>();
  const running = useRef<
    { controller: AbortController; done: Promise<void> } | undefined
  >(undefined);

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
      const result =
        operation === 'save'
          ? await personalGemini.save(key, signal)
          : await personalGemini.remove();
      if (signal.aborted) {
        return;
      }
      if (result.kind === 'left') {
        setError(
          errors[result.error.code] ?? 'settings.gemini.error.unavailable',
        );
      } else {
        setKeyState('');
        setConfigured(operation === 'save');
      }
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
  };
}
