import {
  audioFailure,
  sampleAudioModel,
  sampleAudioPrompt,
} from '@/domain/entities/audio/sample-audio';
import type {
  AudioResult,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { AiDigest } from '@/domain/services/ai/ports';
import type {
  AudioCacheAddress,
  SampleAudioFiles,
  SampleAudioRepository,
} from '@/domain/services/audio-ports';
import type { AiServiceLoader } from '@/domain/use-cases/ai/ai';

import { wavDuration } from './wav';

/** Runs Gemini speech generation with the same consent and cancellation checks for every audio source. */
export async function requestSpeechAudio(
  loadAi: AiServiceLoader,
  input: { text: string; locale: string; voice: string },
  signal: AbortSignal,
  consent: boolean,
) {
  try {
    if (signal.aborted) return audioFailure('cancelled');
    if (!consent)
      return {
        kind: 'left',
        error: { code: 'ai', reason: 'consentRequired' },
      } as const;
    const ai = await loadAi();
    if (signal.aborted) return audioFailure('cancelled');
    if (!ai)
      return {
        kind: 'left',
        error: { code: 'ai', reason: 'notConfigured' },
      } as const;
    const generated = await ai.generate(
      { task: 'synthesize', input: { ...input, settings: {} } },
      { signal, consent: { discloseExternalProcessing: consent } },
    );
    return generated.kind === 'right'
      ? ({ kind: 'right', value: generated.value.output } as const)
      : ({
          kind: 'left',
          error: { code: 'ai', reason: generated.error.code },
        } as const);
  } catch {
    return audioFailure('unavailable');
  }
}

export function createSampleAudio({
  ownerId,
  locale,
  voice,
  repository,
  files,
  digest,
  loadAi,
}: {
  ownerId: string;
  locale: string;
  voice: string;
  repository: SampleAudioRepository;
  files: SampleAudioFiles;
  digest: AiDigest;
  loadAi: AiServiceLoader;
}) {
  async function address(
    source: SampleAudioSource,
  ): Promise<AudioResult<AudioCacheAddress>> {
    try {
      const textHash = await digest(source.text);
      const cacheKey = await digest(
        JSON.stringify([
          ownerId,
          source.materialId,
          source.segmentId,
          source.contentVersion,
          textHash,
          locale,
          voice,
          sampleAudioModel,
          sampleAudioPrompt,
          ...(source.article
            ? [
                'article',
                source.article.lastSegmentId,
                source.article.partIndex ?? null,
              ]
            : []),
        ]),
      );
      if (
        !/^[a-f0-9]{64}$/.test(cacheKey) ||
        !/^[a-f0-9]{64}$/.test(textHash)
      ) {
        return audioFailure('storage');
      }
      return {
        kind: 'right',
        value: { source, cacheKey, textHash, locale, voice },
      };
    } catch {
      return audioFailure('storage');
    }
  }

  async function cached(
    key: AudioCacheAddress,
    historical = false,
  ): Promise<AudioResult<SampleAudioAsset | null>> {
    const saved = await repository.read(key, historical);
    if (saved.kind === 'left' || !saved.value) return saved;
    const exists = await files.matches(saved.value);
    if (exists.kind === 'left') return exists;
    if (exists.value) return saved;
    const marked = await repository.markMissing(key, saved.value);
    return marked.kind === 'left' ? marked : { kind: 'right', value: null };
  }

  return {
    async read(source: SampleAudioSource, historical = false) {
      const key = await address(source);
      return key.kind === 'left' ? key : cached(key.value, historical);
    },
    async generate(
      source: SampleAudioSource,
      signal: AbortSignal,
      consent: boolean,
    ): Promise<AudioResult<SampleAudioAsset>> {
      if (signal.aborted) return audioFailure('cancelled');
      const key = await address(source);
      if (key.kind === 'left') return key;
      const found = await cached(key.value);
      if (found.kind === 'left') return found;
      if (signal.aborted) return audioFailure('cancelled');
      if (found.value) return { kind: 'right', value: found.value };
      const generated = await requestSpeechAudio(
        loadAi,
        { text: source.text, locale, voice },
        signal,
        consent,
      );
      if (signal.aborted) return audioFailure('cancelled');
      if (generated.kind === 'left') return generated;
      const { bytes, mimeType } = generated.value;
      const durationMs =
        mimeType.toLowerCase() === 'audio/wav' ? wavDuration(bytes) : null;
      if (durationMs === null) return audioFailure('invalidAudio');
      const written = await files.put(bytes);
      if (written.kind === 'left') return written;
      if (signal.aborted) {
        const removed = await files.remove(written.value.fileId);
        return removed.kind === 'left' ? removed : audioFailure('cancelled');
      }
      const asset = { ...written.value, byteLength: bytes.length, durationMs };
      const committed = await repository.save(key.value, asset);
      if (committed.kind === 'left') {
        const removed = await files.remove(asset.fileId);
        return removed.kind === 'left' ? removed : committed;
      }
      const { asset: saved, removeFileId } = committed.value;
      if (removeFileId && removeFileId !== saved.fileId) {
        const removed = await files.remove(removeFileId);
        if (removed.kind === 'left') return removed;
      }
      return { kind: 'right', value: saved };
    },
  };
}
