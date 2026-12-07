import { useEffect, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import type { ReaderLocation } from '@/domain/entities/reader/reader';
import { unavailableOfflineDictionary } from '@/domain/services/offline-dictionary';
import { explainContextBaseline } from '@/domain/use-cases/offline-language/baseline';
import type {
  ContextBaselineResult,
  ContextRequest,
} from '@/domain/use-cases/offline-language/baseline';
import { useLearning } from '@/presentation/features/learning/use-learning';

export type ContextMeaningInput = {
  location: ReaderLocation;
  request: ContextRequest;
};

/** The selected occurrence owns the job. Catalog identity is resolved through T21,
 * never inferred from a matching word in an unrelated lesson. No write or model
 * activation happens here; choosing a result remains an editor action.
 */
export function useContextMeaning(input: ContextMeaningInput | null) {
  const { profile, languageProfile } = useLocalWorkspace();
  const { lessons } = useLearning();
  const identity = JSON.stringify([profile.id, languageProfile.id, input]);
  const pending = useRef<AbortController | null>(null);
  const [state, setState] = useState<{
    identity: string;
    busy: boolean;
    result: ContextBaselineResult | null;
  } | null>(null);
  useEffect(() => {
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [identity, lessons]);

  async function explain() {
    if (!input || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ identity, busy: true, result: null });
    try {
      const lesson = await lessons
        .forReader(input.location.materialId)
        .catch(() => null);
      if (controller.signal.aborted) return;
      // The exact editorial branch needs no installed dictionary. A missing pack
      // falls back to manual entry rather than blocking T21 meaning/examples.
      const editorial = await explainContextBaseline(
        input.request,
        unavailableOfflineDictionary,
        lesson,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (editorial.kind === 'catalog' || editorial.kind === 'invalidInput') {
        setState({ identity, busy: false, result: editorial });
        return;
      }
      const dictionary = await localApp
        .offlineDictionary()
        .then(manager => manager.lookup())
        .catch(() => unavailableOfflineDictionary);
      const result = await explainContextBaseline(
        input.request,
        dictionary,
        lesson,
        controller.signal,
      );
      if (!controller.signal.aborted)
        setState({ identity, busy: false, result });
    } catch {
      if (!controller.signal.aborted)
        setState({ identity, busy: false, result: { kind: 'unavailable' } });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }
  const current = state?.identity === identity ? state : null;
  return {
    busy: current?.busy ?? false,
    result: current?.result ?? null,
    explain,
  };
}
