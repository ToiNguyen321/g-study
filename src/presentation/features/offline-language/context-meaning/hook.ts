import { NavigationContext } from '@react-navigation/native';
import { useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { unavailableOfflineDictionary } from '@/domain/services/offline-dictionary';
import type { ContextBaselineResult } from '@/domain/use-cases/offline-language/baseline';
import type { ReaderContextRequest } from '@/domain/use-cases/offline-language/context';
import { explainReaderContext } from '@/domain/use-cases/offline-language/context';
import { useLearning } from '@/presentation/features/learning/use-learning';
import { useReader } from '@/presentation/hooks/use-reader';

/** The selected occurrence owns the job. Catalog identity is resolved through T21,
 * never inferred from a matching word in an unrelated lesson. No write or model
 * activation happens here; choosing a result remains an editor action.
 */
export function useContextMeaning(input: ReaderContextRequest | null) {
  const { profile, languageProfile } = useLocalWorkspace();
  const { lessons } = useLearning();
  const reader = useReader();
  const navigation = useContext(NavigationContext);
  const identity = JSON.stringify([profile.id, languageProfile.id, input]);
  const pending = useRef<AbortController | null>(null);
  const [state, setState] = useState<{
    identity: string;
    busy: boolean;
    result: ContextBaselineResult | null;
  } | null>(null);
  useEffect(() => {
    const abort = () => pending.current?.abort();
    const blur = navigation?.addListener('blur', abort);
    const subscription = AppState.addEventListener('change', value => {
      if (value !== 'active') abort();
    });
    return () => {
      blur?.();
      subscription.remove();
      pending.current?.abort();
      pending.current = null;
    };
  }, [identity, lessons, reader, navigation]);

  async function explain() {
    if (!input || pending.current || navigation?.isFocused() === false) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ identity, busy: true, result: null });
    try {
      const result = await explainReaderContext(
        input,
        reader,
        materialId => lessons.forReader(materialId),
        () =>
          localApp
            .offlineDictionary()
            .then(manager => manager.lookup())
            .catch(() => unavailableOfflineDictionary),
        controller.signal,
      );
      if (!controller.signal.aborted)
        setState({ identity, busy: false, result });
    } catch {
      if (!controller.signal.aborted)
        setState({ identity, busy: false, result: { kind: 'unavailable' } });
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (controller.signal.aborted)
          setState(value =>
            value?.identity === identity && value.busy
              ? { identity, busy: false, result: null }
              : value,
          );
      }
    }
  }
  const current = state?.identity === identity ? state : null;
  return {
    busy: current?.busy ?? false,
    result: current?.result ?? null,
    explain,
  };
}
