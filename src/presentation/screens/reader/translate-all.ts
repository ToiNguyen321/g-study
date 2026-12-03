import type { AiFailureCode, AiMetadata } from '@/domain/entities/ai/ai';
import type { ReaderSegment } from '@/domain/entities/reader/reader';
import type { AiServiceLoader } from '@/domain/use-cases/ai/ai';

export type ArticleAiService = NonNullable<
  Awaited<ReturnType<AiServiceLoader>>
>;

export type TranslateAllOptions = {
  maxItems?: number;
  maxChars?: number;
  quotaDelaysMs?: readonly number[];
  transientDelaysMs?: readonly number[];
  cooldownAfterBatches?: number;
  cooldownMs?: number;
};

const defaultOptions: Required<TranslateAllOptions> = {
  maxItems: 3,
  maxChars: 900,
  quotaDelaysMs: [4000, 8000, 12000],
  transientDelaysMs: [1500, 3000],
  cooldownAfterBatches: 3,
  cooldownMs: 350,
};

const fallbackErrorCodes = new Set<AiFailureCode>([
  'unsupported',
  'invalidResponse',
  'timeout',
  'payloadTooLarge',
]);

/** Splits segments into compact request chunks so progress updates frequently and 20s timeouts are respected. */
export function chunkSegmentsForBatch(
  segments: ReaderSegment[],
  maxItems = defaultOptions.maxItems,
  maxChars = defaultOptions.maxChars,
): ReaderSegment[][] {
  const batches: ReaderSegment[][] = [];
  let current: ReaderSegment[] = [];
  let charCount = 0;
  for (const segment of segments) {
    if (
      current.length > 0 &&
      (current.length >= maxItems || charCount + segment.text.length > maxChars)
    ) {
      batches.push(current);
      current = [];
      charCount = 0;
    }
    current.push(segment);
    charCount += segment.text.length;
  }
  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  if (ms <= 0) return Promise.resolve(true);
  return new Promise(resolve => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Translates an ordered list of reader segments using small Gemini batches,
 * bounded retry/backoff on rate limits or transient timeouts, and per-sentence
 * fallback when a multi-sentence batch cannot be parsed.
 */
export async function runArticleTranslation({
  targets,
  sourceLanguage,
  targetLanguage,
  service,
  signal,
  persist,
  onProgress,
  options,
}: {
  targets: ReaderSegment[];
  sourceLanguage: string;
  targetLanguage: string;
  service: ArticleAiService;
  signal: AbortSignal;
  persist: (
    segmentId: string,
    text: string,
    metadata: AiMetadata,
  ) => Promise<boolean>;
  onProgress: (done: number, total: number) => void;
  options?: TranslateAllOptions;
}): Promise<{
  completed: number;
  error?: AiFailureCode;
  persistFailed?: boolean;
}> {
  const config = { ...defaultOptions, ...options };
  const batches = chunkSegmentsForBatch(
    targets,
    config.maxItems,
    config.maxChars,
  );
  let done = 0;

  async function callWithRetry<R>(
    execute: () => ReturnType<ArticleAiService['generate']>,
  ): Promise<R | AiFailureCode> {
    let quotaAttempt = 0;
    let transientAttempt = 0;
    while (true) {
      if (signal.aborted) return 'cancelled';
      const result = await execute();
      if (signal.aborted) return 'cancelled';
      if (result.kind === 'right') {
        return result.value as R;
      }
      const code = result.error.code;
      if (code === 'quota' && quotaAttempt < config.quotaDelaysMs.length) {
        const delay = config.quotaDelaysMs[quotaAttempt++];
        const ok = await sleepAbortable(delay, signal);
        if (!ok) return 'cancelled';
        continue;
      }
      if (
        (code === 'timeout' || code === 'unavailable') &&
        transientAttempt < config.transientDelaysMs.length
      ) {
        const delay = config.transientDelaysMs[transientAttempt++];
        const ok = await sleepAbortable(delay, signal);
        if (!ok) return 'cancelled';
        continue;
      }
      return code;
    }
  }

  async function translateSingle(
    segment: ReaderSegment,
  ): Promise<{ text: string; metadata: AiMetadata } | AiFailureCode> {
    const result = await callWithRetry<{
      output: { translatedText: string };
      metadata: AiMetadata;
    }>(() =>
      service.generate(
        {
          task: 'translate',
          input: {
            text: segment.text,
            sourceLanguage,
            targetLanguage,
          },
        },
        {
          signal,
          consent: { discloseExternalProcessing: true },
        },
      ),
    );
    if (typeof result === 'string') return result;
    return {
      text: result.output.translatedText,
      metadata: result.metadata,
    };
  }

  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
    if (signal.aborted) return { completed: done, error: 'cancelled' };
    if (
      batchIndex >= config.cooldownAfterBatches &&
      config.cooldownMs > 0 &&
      !(await sleepAbortable(config.cooldownMs, signal))
    ) {
      return { completed: done, error: 'cancelled' };
    }

    const batch = batches[batchIndex];
    const translatedMap = new Map<
      string,
      { text: string; metadata: AiMetadata }
    >();

    if (batch.length > 1) {
      const batchResult = await callWithRetry<{
        output: { translations: { id: string; translatedText: string }[] };
        metadata: AiMetadata;
      }>(() =>
        service.generate(
          {
            task: 'translateBatch',
            input: {
              items: batch.map(item => ({ id: item.id, text: item.text })),
              sourceLanguage,
              targetLanguage,
            },
          },
          {
            signal,
            consent: { discloseExternalProcessing: true },
          },
        ),
      );
      if (typeof batchResult === 'string') {
        if (!fallbackErrorCodes.has(batchResult)) {
          return { completed: done, error: batchResult };
        }
        // Recover by falling back to individual sentence requests instead of aborting the rest.
      } else {
        for (const entry of batchResult.output.translations) {
          translatedMap.set(entry.id, {
            text: entry.translatedText,
            metadata: batchResult.metadata,
          });
        }
      }
    }

    for (const segment of batch) {
      if (signal.aborted) return { completed: done, error: 'cancelled' };
      let entry = translatedMap.get(segment.id);
      if (!entry) {
        const single = await translateSingle(segment);
        if (typeof single === 'string') {
          return { completed: done, error: single };
        }
        entry = single;
      }
      const savedOk = await persist(segment.id, entry.text, entry.metadata);
      if (!savedOk) {
        return { completed: done, persistFailed: true };
      }
      done += 1;
      onProgress(done, targets.length);
    }
  }

  return { completed: done };
}
