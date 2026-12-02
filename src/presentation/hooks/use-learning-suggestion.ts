import { useEffect, useRef, useState } from 'react';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { personalGemini } from '@/di/personal-gemini';
import type {
  AiFailureCode,
  AiRequest,
  AiResponse,
} from '@/domain/entities/ai/ai';

export function useLearningSuggestion() {
  const { profile } = useLocalWorkspace();
  const pending = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<AiFailureCode | null>(null);

  useEffect(() => () => pending.current?.abort(), []);

  function cancel() {
    pending.current?.abort();
    pending.current = null;
    setLoading(false);
    setError(null);
  }

  async function generate<R extends AiRequest>(
    request: R,
    onSuccess: (response: AiResponse<R['task']>) => void,
  ) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setLoading(true);
    setError(null);
    try {
      const service = await personalGemini.service(profile.id);
      if (signal.aborted) return;
      if (!service) {
        setError('notConfigured');
        return;
      }
      const answer = await service.generate(request, {
        signal,
        consent: { discloseExternalProcessing: true },
      });
      if (signal.aborted) return;
      if (answer.kind === 'right') {
        onSuccess(answer.value);
      } else {
        setError(answer.error.code);
      }
    } catch {
      if (!signal.aborted) setError('unavailable');
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!signal.aborted) setLoading(false);
      }
    }
  }

  return { loading, error, setError, generate, cancel };
}
