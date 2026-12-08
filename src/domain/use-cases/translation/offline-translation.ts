import type { AiResponse } from '@/domain/entities/ai/ai';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { LanguagePair } from '@/domain/entities/translation/translation';
import type {
  OfflineTranslationResult,
  OfflineTranslationRuntime,
} from '@/domain/services/offline-translation';
import {
  offlineTranslationFailure,
  offlineTranslationInputLimit,
  offlineTranslationOutputLimit,
  offlineTranslationPair,
} from '@/domain/services/offline-translation';

/** Local translation only; never assesses answers, writes learning data or calls an external provider.
 * Exact-input cache is bounded and process-local because ML Kit does not expose a weight
 * revision. Saved Translation snapshots remain durable through their existing repository.
 */
export function createOfflineTranslation(
  scope: MaterialScope,
  runtime: OfflineTranslationRuntime,
  publicationGuard: () => () => boolean,
) {
  const cache = new Map<string, AiResponse<'translate'>>();
  return {
    available: runtime.available,
    publicationGuard,
    status: () => runtime.status(),
    async translate(
      input: LanguagePair & { text: string },
      signal: AbortSignal,
      priority: 'interactive' | 'article' = 'interactive',
    ): Promise<OfflineTranslationResult<AiResponse<'translate'>>> {
      const text = input.text;
      if (signal.aborted) return offlineTranslationFailure('cancelled');
      if (!text.trim()) return offlineTranslationFailure('invalidInput');
      if (text.length > offlineTranslationInputLimit)
        return offlineTranslationFailure('tooLong');
      const pair = offlineTranslationPair(input);
      if (!pair || !runtime.available)
        return offlineTranslationFailure('unsupported');
      const canPublish = publicationGuard();
      const generation = runtime.cacheGeneration();
      try {
        const status = await runtime.status();
        if (signal.aborted || !canPublish())
          return offlineTranslationFailure('cancelled');
        if (status.kind === 'left') return status;
        if (!status.value.supported)
          return offlineTranslationFailure('unsupported');
        if (!status.value.ready || !status.value.model)
          return offlineTranslationFailure('modelMissing');
        const current = () =>
          !signal.aborted &&
          canPublish() &&
          generation === runtime.cacheGeneration();
        if (!current()) return offlineTranslationFailure('cancelled');
        const key = JSON.stringify([
          scope.ownerId,
          scope.languageProfileId,
          text,
          pair.sourceLanguage,
          pair.targetLanguage,
          status.value.model,
          generation,
          1,
        ]);
        const saved = cache.get(key);
        if (saved) {
          cache.delete(key);
          cache.set(key, saved);
          return { kind: 'right', value: { ...saved, source: 'cache' } };
        }
        const output = await runtime.translate(
          { ...pair, text },
          signal,
          priority,
        );
        if (!current()) return offlineTranslationFailure('cancelled');
        if (output.kind === 'left') return output;
        if (
          !output.value.trim() ||
          output.value.length > offlineTranslationOutputLimit
        )
          return offlineTranslationFailure('invalidResponse');
        const value: AiResponse<'translate'> = {
          task: 'translate',
          metadata: {
            provider: 'google-mlkit',
            model: status.value.model,
            promptVersion: 'offline-translation-1',
            schemaVersion: 1,
          },
          output: { translatedText: output.value },
          source: 'provider',
        };
        cache.set(key, value);
        if (cache.size > 64) {
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
        return { kind: 'right', value };
      } catch {
        return offlineTranslationFailure(
          signal.aborted || !canPublish() ? 'cancelled' : 'modelError',
        );
      }
    },
  };
}
