import type { AiResult } from '@/domain/entities/ai/ai';
import type { AiProvider, ProviderRequest } from '@/domain/services/ai/ports';

/** Test-only scripted provider. It has no credentials or transport. */
export function createFakeAiProvider(
  handler: (
    request: ProviderRequest,
    signal: AbortSignal,
  ) => Promise<AiResult<unknown>>,
) {
  const calls: ProviderRequest[] = [];
  const provider: AiProvider = {
    generate(request, signal) {
      calls.push(request);
      return handler(request, signal);
    },
  };
  return { provider, calls };
}
