import type { AiMetadata } from '@/domain/entities/ai/ai';
import type { ReaderSegment } from '@/domain/entities/reader/reader';
import {
  chunkSegmentsForBatch,
  runArticleTranslation,
} from '@/presentation/screens/reader/translate-all';
import type { ArticleAiService } from '@/presentation/screens/reader/translate-all';

function makeSegments(count: number): ReaderSegment[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `seg-${index + 1}`,
    order: index,
    text: `Sentence number ${index + 1}.`,
    startOffset: index * 20,
    endOffset: index * 20 + 18,
  }));
}

const metadata: AiMetadata = {
  provider: 'gemini',
  model: 'gemini-2.5-flash-lite',
  promptVersion: 'byok-1',
  schemaVersion: 1,
};

describe('[Reader] Full-article translation resilience and progress', () => {
  it('splits 20+ sentence articles into compact chunks, retries transient quota errors, and reports per-sentence progress', async () => {
    const segments = makeSegments(20);
    const chunks = chunkSegmentsForBatch(segments);
    expect(chunks.map(chunk => chunk.length)).toEqual([3, 3, 3, 3, 3, 3, 2]);

    const saved = new Map<string, string>();
    const progressEvents: number[] = [];
    let batchCalls = 0;

    const service: ArticleAiService = {
      generate: (async (
        request: Parameters<ArticleAiService['generate']>[0],
      ) => {
        if (request.task === 'translateBatch') {
          batchCalls += 1;
          // Simulate a mid-article 429 quota hit on the 4th batch before succeeding on retry.
          if (batchCalls === 4) {
            return { kind: 'left', error: { code: 'quota' } };
          }
          return {
            kind: 'right',
            value: {
              task: 'translateBatch',
              metadata,
              source: 'provider',
              output: {
                translations: request.input.items.map(item => ({
                  id: item.id,
                  translatedText: `Dịch ${item.id}`,
                })),
              },
            },
          };
        }
        return { kind: 'left', error: { code: 'unexpected' } };
      }) as ArticleAiService['generate'],
    };

    const outcome = await runArticleTranslation({
      targets: segments,
      sourceLanguage: 'en',
      targetLanguage: 'vi',
      service,
      signal: new AbortController().signal,
      persist: async (segmentId, text) => {
        saved.set(segmentId, text);
        return true;
      },
      onProgress: done => progressEvents.push(done),
      options: {
        quotaDelaysMs: [1, 1],
        transientDelaysMs: [1],
        cooldownMs: 0,
      },
    });

    expect(outcome).toEqual({ completed: 20 });
    expect(batchCalls).toBe(8);
    expect(saved.size).toBe(20);
    expect(progressEvents).toEqual(
      Array.from({ length: 20 }, (_, idx) => idx + 1),
    );
  });

  it('falls back to single-sentence translation when a batch returns invalidResponse or timeout', async () => {
    const segments = makeSegments(3);
    const saved: string[] = [];

    const service: ArticleAiService = {
      generate: (async (
        request: Parameters<ArticleAiService['generate']>[0],
      ) => {
        if (request.task === 'translateBatch') {
          return { kind: 'left', error: { code: 'invalidResponse' } };
        }
        if (request.task === 'translate') {
          return {
            kind: 'right',
            value: {
              task: 'translate',
              metadata,
              source: 'provider',
              output: { translatedText: `OK: ${request.input.text}` },
            },
          };
        }
        return { kind: 'left', error: { code: 'unsupported' } };
      }) as ArticleAiService['generate'],
    };

    const outcome = await runArticleTranslation({
      targets: segments,
      sourceLanguage: 'en',
      targetLanguage: 'vi',
      service,
      signal: new AbortController().signal,
      persist: async segmentId => {
        saved.push(segmentId);
        return true;
      },
      onProgress: () => {},
      options: { quotaDelaysMs: [1], transientDelaysMs: [1], cooldownMs: 0 },
    });

    expect(outcome).toEqual({ completed: 3 });
    expect(saved).toEqual(['seg-1', 'seg-2', 'seg-3']);
  });

  it('preserves already completed sentences and returns error after quota retries are exhausted', async () => {
    const segments = makeSegments(4);
    const saved: string[] = [];
    let calls = 0;

    const service: ArticleAiService = {
      generate: (async (
        request: Parameters<ArticleAiService['generate']>[0],
      ) => {
        calls += 1;
        if (request.task === 'translateBatch') {
          return {
            kind: 'right',
            value: {
              task: 'translateBatch',
              metadata,
              source: 'provider',
              output: {
                translations: request.input.items.map(item => ({
                  id: item.id,
                  translatedText: `Dịch ${item.id}`,
                })),
              },
            },
          };
        }
        return { kind: 'left', error: { code: 'quota' } };
      }) as ArticleAiService['generate'],
    };

    const outcome = await runArticleTranslation({
      targets: segments,
      sourceLanguage: 'en',
      targetLanguage: 'vi',
      service,
      signal: new AbortController().signal,
      persist: async segmentId => {
        saved.push(segmentId);
        return true;
      },
      onProgress: () => {},
      options: { quotaDelaysMs: [1, 1], transientDelaysMs: [1], cooldownMs: 0 },
    });

    expect(outcome).toEqual({ completed: 3, error: 'quota' });
    expect(saved).toEqual(['seg-1', 'seg-2', 'seg-3']);
    // 1 batch call for 3 sentences + 1 initial attempt + 2 retries for segment 4
    expect(calls).toBe(4);
  });
});
