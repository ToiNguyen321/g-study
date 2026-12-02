import { aiFailure } from '@/domain/entities/ai/ai';
import type { AiLimits, AiMetadata, AiResult } from '@/domain/entities/ai/ai';
import {
  sampleAudioMaxBytes,
  sampleAudioModel,
  sampleAudioPrompt,
} from '@/domain/entities/audio/sample-audio';
import { parseProviderEnvelope } from '@/domain/use-cases/ai/validation';
import {
  createGeminiProvider,
  requestGemini,
} from '@/infrastructure/ai/gemini-provider';
import nativeGemini from '@/specs/NativeGStudyGemini';
import type { Spec } from '@/specs/NativeGStudyGemini';

import { localApp } from './local-app';

export const geminiSample = {
  text: 'Good morning.',
  sourceLanguage: 'en',
  targetLanguage: 'vi',
} as const;

const metadata: AiMetadata = {
  provider: 'gemini',
  model: 'gemini-3.5-flash-lite',
  promptVersion: 'byok-1',
  schemaVersion: 1,
};

const limits: AiLimits = {
  maxStringLength: 4000,
  maxItems: 25,
  maxRequestBytes: 32 * 1024,
  maxResponseBytes: 64 * 1024,
  maxAudioBytes: 1,
  timeoutMs: 20_000,
};

export function createPersonalGemini(native: Spec | null) {
  let activeId: string | null = null;
  let reading: Promise<AiResult<string | null>> | undefined;

  function configuration(): Promise<AiResult<string | null>> {
    if (!native) {
      return Promise.resolve(aiFailure('unavailable'));
    }
    reading ??= native
      .configurationId()
      .then(
        (id): AiResult<string | null> => {
          activeId = id ?? null;
          return { kind: 'right', value: activeId };
        },
        (): AiResult<string | null> => {
          activeId = null;
          return aiFailure('storage');
        },
      )
      .finally(() => {
        reading = undefined;
      });
    return reading;
  }

  return {
    configuration,
    async save(key: string, signal: AbortSignal): Promise<AiResult<void>> {
      if (!native) {
        return aiFailure('unavailable');
      }
      const candidate = key.trim();
      if (!/^[A-Za-z0-9_-]{16,512}$/.test(candidate)) {
        return aiFailure('invalidInput');
      }
      const reply = await requestGemini(
        native,
        {
          task: 'translate',
          input: geminiSample,
          metadata,
        },
        signal,
        '',
        candidate,
      );
      if (reply.kind === 'left') {
        return reply;
      }
      if (!parseProviderEnvelope('translate', reply.value, metadata, limits)) {
        return aiFailure('invalidResponse');
      }
      await reading;
      if (signal.aborted) {
        return aiFailure('cancelled');
      }
      try {
        activeId = await native.saveKey(candidate);
        return { kind: 'right', value: undefined };
      } catch {
        return aiFailure('storage');
      }
    },
    async remove(): Promise<AiResult<void>> {
      if (!native) {
        return aiFailure('unavailable');
      }
      await reading;
      try {
        await native.removeKey();
        activeId = null;
        return { kind: 'right', value: undefined };
      } catch {
        return aiFailure('storage');
      }
    },
    digest: (input: string) =>
      native
        ? native.digest(input)
        : Promise.reject(new Error('Native digest unavailable.')),
    async service(ownerId: string, mode: 'text' | 'speech' = 'text') {
      const stored = await configuration();
      if (!native || stored.kind === 'left' || !stored.value) {
        return null;
      }
      const id = stored.value;
      return localApp.ai(ownerId, {
        config: {
          id,
          models:
            mode === 'speech'
              ? {
                  synthesize: {
                    ...metadata,
                    model: sampleAudioModel,
                    promptVersion: sampleAudioPrompt,
                  },
                }
              : {
                  explainVocabulary: metadata,
                  translate: metadata,
                  assessTranslation: { ...metadata, promptVersion: 'byok-2' },
                },
        },
        limits:
          mode === 'speech'
            ? {
                ...limits,
                maxAudioBytes: sampleAudioMaxBytes,
                timeoutMs: 45_000,
              }
            : limits,
        getAccess: () => ({
          aiEnabled: activeId !== null,
          providerConfigId: activeId,
        }),
        provider: createGeminiProvider(native, id),
        digest: input => native.digest(input),
      });
    },
  };
}

export const personalGemini = createPersonalGemini(nativeGemini ?? null);
