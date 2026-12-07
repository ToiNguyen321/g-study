import { isGeminiAvailable } from '@/app/feature-flags';
import { aiFailure } from '@/domain/entities/ai/ai';
import type { AiLimits, AiMetadata, AiResult } from '@/domain/entities/ai/ai';
import {
  sampleAudioMaxBytes,
  sampleAudioModel,
  sampleAudioPrompt,
} from '@/domain/entities/audio/sample-audio';
import { recordingMaxBytes } from '@/domain/entities/recording/recording';
import {
  parseProviderEnvelope,
  utf8Bytes,
} from '@/domain/use-cases/ai/validation';
import { parseStudyReport } from '@/domain/analytics/study-report';
import type {
  StudyReport,
  StudyReportInput,
} from '@/domain/analytics/study-report';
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

const fallbackTextModels = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
] as const;

const metadata: AiMetadata = {
  provider: 'gemini',
  model: fallbackTextModels[0],
  promptVersion: 'byok-1',
  schemaVersion: 1,
};

const limits: AiLimits = {
  maxStringLength: 4_000,
  maxItems: 25,
  maxRequestBytes: 32 * 1024,
  maxResponseBytes: 64 * 1024,
  maxAudioBytes: 1,
  timeoutMs: 20_000,
};

/** Removes accidental clipboard invisible characters, line breaks, and wrapping quotes around a pasted API key. */
export function sanitizeGeminiApiKey(raw: string): string {
  let cleaned = raw.replace(/[\u200B-\u200D\uFEFF\s]+/g, '');
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
    (cleaned.startsWith('`') && cleaned.endsWith('`'))
  ) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned;
}

export function createPersonalGemini(native: Spec | null) {
  let activeId: string | null = null;
  let activeModel: string = fallbackTextModels[0];
  let reading: Promise<AiResult<string | null>> | undefined;

  function configuration(): Promise<AiResult<string | null>> {
    if (!isGeminiAvailable() || !native) {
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
      if (!isGeminiAvailable() || !native) {
        return aiFailure('unavailable');
      }
      const candidate = sanitizeGeminiApiKey(key);
      if (!/^[A-Za-z0-9._-]{16,512}$/.test(candidate)) {
        return aiFailure('invalidInput');
      }

      let resolved = false;
      let lastFailure: AiResult<void> = aiFailure('unavailable');
      for (const candidateModel of fallbackTextModels) {
        const attemptMetadata: AiMetadata = {
          ...metadata,
          model: candidateModel,
        };
        const reply = await requestGemini(
          native,
          {
            task: 'translate',
            input: geminiSample,
            metadata: attemptMetadata,
          },
          signal,
          '',
          candidate,
        );
        if (reply.kind === 'left') {
          lastFailure = reply;
          if (reply.error.code === 'unsupported') {
            continue;
          }
          return reply;
        }
        if (
          !parseProviderEnvelope(
            'translate',
            reply.value,
            attemptMetadata,
            limits,
          )
        ) {
          return aiFailure('invalidResponse');
        }
        activeModel = candidateModel;
        resolved = true;
        break;
      }

      if (!resolved) {
        return lastFailure;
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
    /** Sends only the approved aggregate after the caller collects explicit consent. */
    async studyReport(
      input: StudyReportInput,
      signal: AbortSignal,
    ): Promise<AiResult<{ report: StudyReport; metadata: AiMetadata }>> {
      if (!native) return aiFailure('unavailable');
      if (signal.aborted) return aiFailure('cancelled');
      if (utf8Bytes(JSON.stringify(input)) > 16 * 1024)
        return aiFailure('payloadTooLarge');

      const stored = await configuration();
      if (stored.kind === 'left') return stored;
      if (!stored.value) return aiFailure('notConfigured');

      const reportMetadata = {
        ...metadata,
        model: activeModel,
        promptVersion: 'study-insights-1',
      };
      const reply = await requestGemini(
        native,
        { task: 'studyInsights', input, metadata: reportMetadata },
        signal,
        stored.value,
      );
      if (reply.kind === 'left') return reply;
      if (utf8Bytes(JSON.stringify(reply.value)) > limits.maxResponseBytes)
        return aiFailure('invalidResponse');
      const report = parseStudyReport(
        (reply.value as { output?: unknown }).output,
        input,
      );
      return report
        ? { kind: 'right', value: { report, metadata: reportMetadata } }
        : aiFailure('invalidResponse');
    },
    async service(
      ownerId: string,
      mode: 'text' | 'speech' | 'speaking' = 'text',
    ) {
      const stored = await configuration();
      if (!native || stored.kind === 'left' || !stored.value) {
        return null;
      }
      const id = stored.value;
      const textMetadata: AiMetadata = { ...metadata, model: activeModel };
      return localApp.ai(ownerId, {
        config: {
          id,
          models:
            mode === 'speech'
              ? {
                  synthesize: {
                    ...textMetadata,
                    model: sampleAudioModel,
                    promptVersion: sampleAudioPrompt,
                  },
                }
              : mode === 'speaking'
              ? {
                  assessSpeaking: {
                    ...textMetadata,
                    promptVersion: 'speaking-1',
                  },
                }
              : {
                  explainVocabulary: textMetadata,
                  translate: textMetadata,
                  translateBatch: textMetadata,
                  assessTranslation: {
                    ...textMetadata,
                    promptVersion: 'byok-2',
                  },
                },
        },
        limits:
          mode === 'speech'
            ? {
                ...limits,
                maxAudioBytes: sampleAudioMaxBytes,
                timeoutMs: 45_000,
              }
            : mode === 'speaking'
            ? {
                ...limits,
                maxAudioBytes: recordingMaxBytes,
                maxRequestBytes: recordingMaxBytes + 64 * 1024,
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
