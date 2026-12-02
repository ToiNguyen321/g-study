import { aiFailure } from '@/domain/entities/ai/ai';
import type {
  AiLimits,
  AiMetadata,
  AiRequest,
  AiResponse,
  AiResult,
  AiTask,
  CacheableAiTask,
} from '@/domain/entities/ai/ai';
import type {
  AiCache,
  AiDigest,
  AiProvider,
  ProviderRequest,
} from '@/domain/services/ai/ports';

import { createAiRequests } from './requests';
import {
  parseProviderEnvelope,
  prepareProviderRequest,
  utf8Bytes,
  validateLimits,
  validateMetadata,
  validAttemptId,
} from './validation';

export type AiServiceLoader = () => Promise<Pick<
  ReturnType<typeof createAiService>,
  'generate'
> | null>;

type AiOptions = {
  signal?: AbortSignal;
  consent?: { discloseExternalProcessing: boolean; sendRecording?: boolean };
};

export type AiServiceOptions = {
  config: { id: string; models: Partial<Record<AiTask, AiMetadata>> };
  limits: AiLimits;
  getAccess: () => {
    aiEnabled: boolean;
    providerConfigId: string | null;
    online?: boolean;
  };
  provider: AiProvider;
  digest: AiDigest;
};

function cacheable(task: AiTask): task is CacheableAiTask {
  return task === 'explainVocabulary' || task === 'translate';
}

function requestBytes(request: ProviderRequest) {
  if (request.task === 'assessSpeaking') {
    const { audio, ...input } = request.input;
    return (
      audio.bytes.byteLength +
      utf8Bytes(
        JSON.stringify({
          ...request,
          input: { ...input, mimeType: audio.mimeType },
        }),
      )
    );
  }
  return utf8Bytes(JSON.stringify(request));
}

/** Validates request/response, coalesces identical work and caches only text generation. */
export function createAiService(
  { config, limits, getAccess, provider, digest }: AiServiceOptions,
  cache: AiCache,
) {
  const request = createAiRequests(limits.timeoutMs);

  function configurationError() {
    const access = getAccess();
    if (!access.aiEnabled) {
      return aiFailure('disabled');
    }
    return !config.id ||
      access.providerConfigId !== config.id ||
      !validateLimits(limits)
      ? aiFailure('notConfigured')
      : null;
  }

  return {
    async generate<R extends AiRequest>(
      call: R,
      options: AiOptions = {},
    ): Promise<AiResult<AiResponse<R['task']>>> {
      const { signal, consent } = options;
      if (signal?.aborted) {
        return aiFailure('cancelled');
      }
      const blocked = configurationError();
      if (blocked) {
        return blocked;
      }
      if (!Object.prototype.hasOwnProperty.call(config.models, call.task)) {
        return aiFailure('unsupported');
      }
      const metadata = validateMetadata(config.models[call.task], limits);
      if (!metadata) {
        return aiFailure('notConfigured');
      }
      if (
        (call.task === 'assessTranslation' || call.task === 'assessSpeaking') &&
        !validAttemptId(call.attemptId, limits)
      ) {
        return aiFailure('invalidInput');
      }
      const input = prepareProviderRequest(call, metadata, limits);
      if (!input) {
        return aiFailure('invalidInput');
      }
      if (requestBytes(input) > limits.maxRequestBytes) {
        return aiFailure('payloadTooLarge');
      }
      const task: R['task'] = call.task;
      const cacheTask = cacheable(task) ? task : null;
      let key: string | null = null;

      if (cacheTask) {
        try {
          key = await digest(JSON.stringify([config.id, input]));
          if (!/^[a-f0-9]{64}$/.test(key)) {
            return aiFailure('storage');
          }
        } catch {
          return aiFailure('storage');
        }
        if (signal?.aborted) {
          return aiFailure('cancelled');
        }
        const cached = await cache.get(cacheTask, key, metadata.schemaVersion);
        if (signal?.aborted) {
          return aiFailure('cancelled');
        }
        const changed = configurationError();
        if (changed) {
          return changed;
        }
        if (cached.kind === 'left') {
          return cached;
        }
        const output = parseProviderEnvelope<R['task']>(
          task,
          cached.value,
          metadata,
          limits,
        );
        if (output) {
          return {
            kind: 'right',
            value: { task, metadata, output, source: 'cache' },
          };
        }
      }
      if (getAccess().online === false) {
        return aiFailure('offline');
      }
      if (
        consent?.discloseExternalProcessing !== true ||
        (task === 'assessSpeaking' && consent.sendRecording !== true)
      ) {
        return aiFailure('consentRequired');
      }

      const cacheKey = key;
      // Keep attempt identity local and never reuse an assessment result across attempts.
      const flightKey =
        cacheKey ??
        (call.task === 'assessTranslation'
          ? JSON.stringify([config.id, call.attemptId, input])
          : null);
      const received = await request(flightKey, signal, async controller => {
        const beforeSend = configurationError();
        if (beforeSend) {
          return beforeSend;
        }
        if (getAccess().online === false) {
          return aiFailure('offline');
        }
        const result = await provider.generate(input, controller);
        if (controller.aborted) {
          return aiFailure('cancelled');
        }
        const afterSend = configurationError();
        if (afterSend) {
          return afterSend;
        }
        if (result.kind === 'left') {
          return result;
        }
        const output = parseProviderEnvelope<R['task']>(
          task,
          result.value,
          metadata,
          limits,
        );
        if (!output) {
          return aiFailure('invalidResponse');
        }
        const envelope = { metadata, output };
        if (
          task !== 'synthesize' &&
          utf8Bytes(JSON.stringify(envelope)) > limits.maxResponseBytes
        ) {
          return aiFailure('invalidResponse');
        }
        if (cacheTask && cacheKey) {
          const written = await cache.put(
            cacheTask,
            cacheKey,
            metadata.schemaVersion,
            envelope,
          );
          if (written.kind === 'left') {
            return written;
          }
        }
        return { kind: 'right', value: envelope };
      });
      const afterRequest = configurationError();
      if (afterRequest) {
        return afterRequest;
      }
      if (received.kind === 'left') {
        return received;
      }
      const output = parseProviderEnvelope<R['task']>(
        task,
        received.value,
        metadata,
        limits,
      );
      return output
        ? {
            kind: 'right',
            value: { task, metadata, output, source: 'provider' },
          }
        : aiFailure('invalidResponse');
    },
  };
}
