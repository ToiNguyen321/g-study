import { NavigationContext } from '@react-navigation/native';
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import {
  composeOfflineTranslation,
  offlineTranslationModels,
} from '@/di/offline-translation';
import type { AiResponse } from '@/domain/entities/ai/ai';
import type { LanguagePair } from '@/domain/entities/translation/translation';
import type { OfflineTranslationError } from '@/domain/services/offline-translation';

/** Owns one interactive request; scope/unmount cancels callbacks without releasing native early. */
export function useOfflineTranslation() {
  const { profile, languageProfile } = useLocalWorkspace();
  const navigation = useContext(NavigationContext);
  const service = useMemo(
    () =>
      composeOfflineTranslation({
        ownerId: profile.id,
        languageProfileId: languageProfile.id,
      }),
    [profile.id, languageProfile.id],
  );
  const pending = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<OfflineTranslationError | null>(null);
  useEffect(() => {
    mounted.current = true;
    const abort = () => pending.current?.abort();
    const blur = navigation?.addListener('blur', abort);
    const state = AppState.addEventListener('change', value => {
      if (value !== 'active') abort();
    });
    return () => {
      mounted.current = false;
      pending.current?.abort();
      blur?.();
      state.remove();
    };
  }, [navigation]);
  useEffect(() => {
    setError(null);
    // Keep the request busy across profile changes until native settles. Clearing
    // this ref early would allow a second job to contend for the same T24 lease.
    return () => {
      pending.current?.abort();
    };
  }, [service]);
  useEffect(() => {
    let active = true;
    const unsubscribe = offlineTranslationModels.subscribe(() => {
      if (offlineTranslationModels.operation()) return;
      // Successful setup clears the old missing-model message without starting
      // inference or replacing the user's manual draft.
      service.status().then(result => {
        if (active && result.kind === 'right' && result.value.ready) {
          setError(previous =>
            previous?.code === 'modelMissing' ? null : previous,
          );
        }
      });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [service]);

  const cancel = useCallback(() => {
    pending.current?.abort();
    // Cancellation fences publication; it does not mean the SDK has stopped.
    // Retain loading until finally so a retry is never silently ignored.
    if (!pending.current) setLoading(false);
    setError(null);
  }, []);
  const generate = useCallback(
    async (
      input: LanguagePair & { text: string },
      onSuccess: (response: AiResponse<'translate'>) => void | Promise<void>,
    ) => {
      if (pending.current || navigation?.isFocused() === false) return;
      const controller = new AbortController();
      pending.current = controller;
      setLoading(true);
      setError(null);
      try {
        const result = await service.translate(input, controller.signal);
        if (controller.signal.aborted) return;
        if (result.kind === 'right') await onSuccess(result.value);
        else setError(result.error);
      } finally {
        if (pending.current === controller) {
          pending.current = null;
          if (mounted.current) setLoading(false);
        }
      }
    },
    [service, navigation],
  );
  return {
    service,
    available: service.available,
    loading,
    error,
    setError,
    cancel,
    generate,
  };
}
