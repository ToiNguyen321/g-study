import type {
  OfflineAsset,
  OfflineClip,
  OfflineConfig,
  OfflineJob,
  OfflineJobState,
  OfflineModelId,
  OfflineModelProgress,
  OfflineProgress,
  OfflineVoiceId,
} from '@/domain/entities/audio/offline-tts';
import {
  audioFailure,
  sampleAudioModel,
  sampleAudioPrompt,
  sampleAudioVoicePreviewText,
} from '@/domain/entities/audio/sample-audio';
import type {
  AudioResult,
  SampleAudioSource,
  SampleAudioVoice,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioFiles } from '@/domain/services/audio-ports';
import type {
  OfflineSpeechProvider,
  OfflineSpeechRepository,
} from '@/domain/services/offline-tts-ports';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';

import { wavDuration } from './wav';
import { geminiTrialText, splitGeminiTrialWav } from './gemini-article-trial';

const right = <T>(value: T) => ({ kind: 'right', value } as const);
const pipelineVersion = 'kitten-rn-1.2.0-model-0.8-wav24-v1';

export function offlineCacheKey(config: OfflineConfig, text: string) {
  return sha256Hex(
    encodeUtf8(
      JSON.stringify([
        'kitten',
        config.model,
        config.voice,
        'en',
        pipelineVersion,
        text,
      ]),
    ),
  );
}

type ActiveJob = {
  materialId: string;
  stop?: 'paused' | 'cancelled' | 'interrupted';
};
type Priority = 'interactive' | 'lesson';
type SynthesizeClip = () => Promise<AudioResult<Uint8Array>>;

export function createOfflineTts(
  repository: OfflineSpeechRepository,
  provider: OfflineSpeechProvider,
  files: SampleAudioFiles,
  fileInUse: (fileId: string) => boolean,
  publicationGuard: () => () => boolean = () => () => true,
) {
  let activeJob: ActiveJob | null = null;
  let maintenance = false;
  let binding = 0;
  const inFlight = new Map<string, Promise<AudioResult<OfflineAsset>>>();

  async function withMaintenance<T>(action: () => Promise<AudioResult<T>>) {
    if (maintenance || activeJob || inFlight.size || binding)
      return audioFailure('offlineBusy');
    maintenance = true;
    try {
      return await action();
    } finally {
      maintenance = false;
    }
  }

  async function cached(cacheKey: string) {
    const result = await repository.asset(cacheKey);
    if (result.kind === 'left' || !result.value) return result;
    const matches = await files.matches(result.value);
    if (matches.kind === 'left') return matches;
    if (matches.value) return result;
    const missing = await repository.markMissing(result.value);
    return missing.kind === 'left' ? missing : right(null);
  }

  async function generateAsset(
    key: string,
    signal: AbortSignal,
    synthesize: SynthesizeClip,
  ): Promise<AudioResult<OfflineAsset>> {
    if (signal.aborted) return audioFailure('cancelled');
    if (maintenance) return audioFailure('offlineBusy');
    const existing = inFlight.get(key);
    if (existing) return existing;
    const canPublish = publicationGuard();
    const request = (async () => {
      const saved = await cached(key);
      if (saved.kind === 'left') return saved;
      if (saved.value) return right(saved.value);
      // Cache hits never start synthesis. Stop before spending work if the
      // caller already left while the cache was being checked.
      if (signal.aborted || !canPublish()) return audioFailure('cancelled');
      const generated = await synthesize();
      if (generated.kind === 'left') return generated;
      if (!canPublish()) return audioFailure('cancelled');
      const bytes = generated.value;
      const durationMs = wavDuration(bytes);
      if (durationMs === null) return audioFailure('invalidAudio');
      const stored = await files.put(bytes);
      if (stored.kind === 'left') return stored;
      if (!canPublish()) {
        const removed = await files.remove(stored.value.fileId);
        return removed.kind === 'left' ? removed : audioFailure('cancelled');
      }
      const asset = {
        ...stored.value,
        cacheKey: key,
        byteLength: bytes.length,
        durationMs,
      };
      const committed = await repository.saveAsset(asset);
      if (committed.kind === 'left') {
        const removed = await files.remove(asset.fileId);
        return removed.kind === 'left' ? removed : committed;
      }
      return committed;
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, request);
    return request;
  }

  async function selectedConfig(
    source?: Pick<SampleAudioSource, 'materialId' | 'contentVersion'>,
  ) {
    if (source) {
      const job = await repository.activeJob(
        source.materialId,
        source.contentVersion,
      );
      if (job.kind === 'left') return job;
      if (job.value) return right(job.value.config);
    }
    const settings = await repository.settings();
    if (settings.kind === 'left') return settings;
    const { model, voice } = settings.value;
    return right(model ? { model, voice } : null);
  }

  async function readSentence(
    source: SampleAudioSource,
    config: OfflineConfig,
    historical = false,
  ) {
    const current = await repository.currentSource(source, historical);
    if (current.kind === 'left') return current;
    return cached(offlineCacheKey(config, source.text));
  }

  async function generatedClip(
    clip: OfflineClip,
    key: string,
    signal: AbortSignal,
    synthesize: SynthesizeClip,
    source?: SampleAudioSource,
  ) {
    if (!clip.text.trim()) return audioFailure('offlineInvalidText');
    if (maintenance) return audioFailure('offlineBusy');
    const canPublish = publicationGuard();
    binding++;
    try {
      const output = await generateAsset(key, signal, synthesize);
      if (output.kind === 'left') return output;
      if (signal.aborted || !canPublish()) return audioFailure('cancelled');
      const linked = await repository.bindClip(
        clip,
        output.value.cacheKey,
        source,
      );
      return linked.kind === 'left' ? linked : output;
    } finally {
      binding--;
    }
  }

  function synthesizeOffline(
    config: OfflineConfig,
    text: string,
    priority: Priority,
  ): SynthesizeClip {
    // Keep shared offline synthesis independent of any one caller.
    return async () => {
      const result = await provider.synthesize(
        config,
        text,
        new AbortController().signal,
        priority,
      );
      if (result.kind === 'left') return result;
      const space = await provider.hasAudioSpace(result.value.length * 2);
      if (space.kind === 'left') return space;
      return space.value ? result : audioFailure('offlineStorageFull');
    };
  }

  function generateClip(
    config: OfflineConfig,
    clip: OfflineClip,
    signal: AbortSignal,
    source?: SampleAudioSource,
  ) {
    return generatedClip(
      clip,
      offlineCacheKey(config, clip.text),
      signal,
      synthesizeOffline(config, clip.text, 'interactive'),
      source,
    );
  }

  async function collect() {
    const pending = await repository.collect();
    if (pending.kind === 'left') return pending;
    for (const fileId of pending.value) {
      if (fileInUse(fileId)) continue;
      const removed = await files.remove(fileId);
      if (removed.kind === 'left') return removed;
      const cleared = await repository.clearedFiles([fileId]);
      if (cleared.kind === 'left') return cleared;
    }
    return right(undefined);
  }

  function plan(config: OfflineConfig, sources: readonly SampleAudioSource[]) {
    return sources.map((source, index) => ({
      source,
      index,
      cacheKey: offlineCacheKey(config, source.text),
    }));
  }

  async function readPlan(
    config: OfflineConfig,
    sources: readonly SampleAudioSource[],
  ) {
    const items = plan(config, sources);
    const available: boolean[] = [];
    for (const item of items) {
      const result = await cached(item.cacheKey);
      if (result.kind === 'left') return result;
      available.push(result.value !== null);
    }
    return right({ items, available });
  }

  return {
    settings: repository.settings,
    models: provider.models,
    settingsFor: selectedConfig,
    job: repository.activeJob,
    storage: repository.storage,
    lessons: repository.listLessons,
    readSentence,
    install: (
      id: OfflineModelId,
      repair: boolean,
      progress: (update: OfflineModelProgress) => void,
    ) => withMaintenance(() => provider.install(id, repair, progress)),
    useModel: (id: OfflineModelId) =>
      withMaintenance(async () => {
        const settings = await repository.settings();
        if (settings.kind === 'left') return settings;
        const ready = await provider.prepare(id);
        return ready.kind === 'left'
          ? ready
          : repository.saveSettings({ ...settings.value, model: id });
      }),
    removeModel: (id: OfflineModelId) =>
      withMaintenance(async () => {
        const settings = await repository.settings();
        if (settings.kind === 'left') return settings;
        return settings.value.model === id
          ? audioFailure('offlineBusy')
          : provider.remove(id);
      }),
    selectVoice: (voice: OfflineVoiceId) =>
      withMaintenance(async () => {
        const settings = await repository.settings();
        return settings.kind === 'left'
          ? settings
          : repository.saveSettings({ ...settings.value, voice });
      }),
    clean: () => withMaintenance(collect),
    deleteLesson: (materialId: string) =>
      withMaintenance(async () => {
        const deleted = await repository.deleteLesson(materialId);
        return deleted.kind === 'left' ? deleted : collect();
      }),
    generateClip,
    /** Prepares an isolated preview playlist without publishing the estimated cuts as study audio. */
    async prepareGeminiArticleTrial(
      sources: readonly SampleAudioSource[],
      options: {
        voice: string;
        locale: string;
        signal: AbortSignal;
        cacheOnly: boolean;
        synthesize: (text: string) => Promise<AudioResult<Uint8Array>>;
      },
    ) {
      const { voice, locale, signal, cacheOnly, synthesize } = options;
      const text = geminiTrialText(sources);
      if (!text) return audioFailure('offlineInvalidText');
      if (maintenance) return audioFailure('offlineBusy');
      const first = sources[0];
      const prefix = sha256Hex(
        encodeUtf8(
          JSON.stringify([
            'gemini-article-pause-trial-v1',
            sampleAudioModel,
            sampleAudioPrompt,
            first.materialId,
            first.contentVersion,
            voice,
            locale,
            text,
          ]),
        ),
      );
      binding++;
      try {
        const keys = sources.map(source =>
          sha256Hex(encodeUtf8(`${prefix}:${source.segmentId}`)),
        );
        const assets: (OfflineAsset | null)[] = [];
        for (const [index, source] of sources.entries()) {
          if (signal.aborted) return audioFailure('cancelled');
          if (
            source.materialId !== first.materialId ||
            source.contentVersion !== first.contentVersion
          )
            return audioFailure('stale');
          const current = await repository.currentSource(source);
          if (current.kind === 'left') return current;
          const asset = await cached(keys[index]);
          if (asset.kind === 'left') return asset;
          assets.push(asset.value);
        }
        if (assets.every(asset => asset !== null)) return right(assets);
        if (cacheOnly) return audioFailure('missing');
        if (signal.aborted) return audioFailure('cancelled');
        const result = await synthesize(text);
        if (result.kind === 'left') return result;
        if (signal.aborted) return audioFailure('cancelled');
        const clips = splitGeminiTrialWav(result.value, sources.length);
        if (!clips) return audioFailure('trialBoundaries');
        // A replacement must not combine clips from two separate Gemini takes.
        for (const asset of assets) {
          if (!asset) continue;
          const removed = await repository.markMissing(asset);
          if (removed.kind === 'left') return removed;
        }
        const saved: OfflineAsset[] = [];
        for (const [index, source] of sources.entries()) {
          const asset = await generatedClip(
            {
              kind: 'sentence',
              ref: `${source.materialId}:${source.segmentId}`,
              text: source.text,
            },
            keys[index],
            signal,
            async () => right(clips[index]),
            source,
          );
          if (asset.kind === 'left') return asset;
          saved.push(asset.value);
        }
        return right(saved);
      } finally {
        binding--;
      }
    },
    /** Stores the fixed Gemini sample separately from KittenTTS and lesson audio. */
    generateGeminiPreview(
      voice: SampleAudioVoice,
      signal: AbortSignal,
      synthesize: SynthesizeClip,
    ) {
      const key = sha256Hex(
        encodeUtf8(
          JSON.stringify([
            'gemini-voice-preview',
            sampleAudioModel,
            sampleAudioPrompt,
            voice,
            sampleAudioVoicePreviewText,
          ]),
        ),
      );
      return generatedClip(
        {
          kind: 'preview',
          ref: `gemini:${voice}`,
          text: sampleAudioVoicePreviewText,
        },
        key,
        signal,
        synthesize,
      );
    },
    async generateSentence(
      source: SampleAudioSource,
      config: OfflineConfig,
      signal: AbortSignal,
    ) {
      const valid = await repository.currentSource(source);
      if (valid.kind === 'left') return valid;
      return generateClip(
        config,
        {
          kind: 'sentence',
          ref: `${source.materialId}:${source.segmentId}`,
          text: source.text,
        },
        signal,
        source,
      );
    },
    async inspect(
      config: OfflineConfig,
      sources: readonly SampleAudioSource[],
    ) {
      const result = await readPlan(config, sources);
      return result.kind === 'left'
        ? result
        : right(result.value.available.filter(Boolean).length);
    },
    requestStop(materialId: string, state: NonNullable<ActiveJob['stop']>) {
      if (activeJob?.materialId === materialId) activeJob.stop ??= state;
    },
    async cancelJob(job: OfflineJob) {
      if (activeJob?.materialId === job.materialId) {
        activeJob.stop ??= 'cancelled';
        return right(undefined);
      }
      return repository.updateJob(job, 'cancelled');
    },
    async run(
      config: OfflineConfig,
      sources: readonly SampleAudioSource[],
      onProgress: (progress: OfflineProgress) => void,
      cacheOnly = false,
    ): Promise<AudioResult<OfflineJobState>> {
      if (maintenance || activeJob) return audioFailure('offlineBusy');
      const materialId = sources[0]?.materialId;
      if (!materialId) return audioFailure('offlineInvalidText');
      const execution: ActiveJob = { materialId };
      activeJob = execution;
      try {
        const planned = await readPlan(config, sources);
        if (planned.kind === 'left') return planned;
        const { items, available } = planned.value;
        if (available.includes(false)) {
          if (cacheOnly) return audioFailure('missing');
          const ready = await provider.prepare(config.model);
          if (ready.kind === 'left') return ready;
        }
        const started = await repository.startJob(config, items);
        if (started.kind === 'left') return started;
        const job = started.value;
        let ready = available.filter(Boolean).length;
        async function finish(state: OfflineJobState) {
          const saved = await repository.updateJob(job, state);
          if (saved.kind === 'left') return saved;
          onProgress({ job: { ...job, state }, total: items.length, ready });
          return right(state);
        }
        onProgress({ job, total: items.length, ready });
        const waveformSignal = new AbortController().signal;
        for (const { source, index } of items) {
          if (execution.stop) return await finish(execution.stop);
          const current = await repository.currentSource(source);
          if (current.kind === 'left') {
            const saved = await finish('failed');
            return saved.kind === 'left' ? saved : current;
          }
          if (available[index]) continue;
          onProgress({ job, total: items.length, ready, currentIndex: index });
          const generated = !source.text.trim()
            ? audioFailure('offlineInvalidText')
            : await generateAsset(
                offlineCacheKey(config, source.text),
                waveformSignal,
                synthesizeOffline(config, source.text, 'lesson'),
              );
          if (generated.kind === 'left') {
            const saved = await finish('failed');
            return saved.kind === 'left' ? saved : generated;
          }
          const stillCurrent = await repository.currentSource(source);
          if (stillCurrent.kind === 'left') {
            const saved = await finish('failed');
            return saved.kind === 'left' ? saved : stillCurrent;
          }
          ready++;
          // Keep currentIndex until the next sentence starts so the progress row stays mounted.
          onProgress({ job, total: items.length, ready, currentIndex: index });
        }
        return await finish(execution.stop ?? 'completed');
      } finally {
        activeJob = null;
      }
    },
  };
}

export type OfflineTtsService = ReturnType<typeof createOfflineTts>;
