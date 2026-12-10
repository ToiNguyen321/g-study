import type { KittenTTS } from '@kittentts/react-native';
import { AppState, Platform } from 'react-native';

import { resolveOfflineCapability } from '@/domain/offline-ai/capability';
import { offlineModels } from '@/domain/entities/audio/offline-tts';
import type { OfflineModelId } from '@/domain/entities/audio/offline-tts';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type { AudioResult } from '@/domain/entities/audio/sample-audio';
import type { OfflineSpeechProvider } from '@/domain/services/offline-tts-ports';
import { offlineInference } from '@/infrastructure/offline-ai/inference';
import { offlineModelDownloads } from '@/infrastructure/offline-ai/model-pack';
import { downloadKittenAssets, KittenDownloadFailure } from './kitten-download';

type QueuedOperation = () => Promise<void>;
const idleEngineTimeoutMs = 30_000;
const engineOwner = 'kitten-tts';
const success = <T>(value: T) => ({ kind: 'right', value } as const);
const nativeModules = {
  loadSdk: (): Promise<typeof import('@kittentts/react-native')> =>
    import('@kittentts/react-native'),
  loadFileSystem: () => import('react-native-fs'),
};

/**
 * Serializes engine access and retains the installed model until a replacement loads.
 * Native modules load on demand. Tests can supply loaders for the SDK and file system.
 */
export function createKittenSpeechProvider(
  modules = nativeModules,
  downloadAssets = downloadKittenAssets,
): OfflineSpeechProvider {
  let engine: { model: OfflineModelId; value: KittenTTS } | undefined;
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  let memoryWarning: ReturnType<typeof AppState.addEventListener> | undefined;
  let releaseResident: (() => void) | undefined;
  let disposal: Promise<void> | undefined;
  let running = false;
  const interactive: QueuedOperation[] = [];
  const lesson: QueuedOperation[] = [];

  async function drain() {
    if (running) return;
    running = true;
    try {
      let next = interactive.shift() ?? lesson.shift();
      while (next) {
        await next();
        next = interactive.shift() ?? lesson.shift();
      }
    } finally {
      running = false;
    }
  }

  function enqueue<T>(
    work: () => Promise<AudioResult<T>>,
    priority: 'interactive' | 'lesson' = 'interactive',
  ) {
    return new Promise<AudioResult<T>>(resolve => {
      const queue = priority === 'lesson' ? lesson : interactive;
      queue.push(async () => {
        try {
          resolve(await work());
        } catch {
          resolve(audioFailure('unavailable'));
        }
      });
      drain();
    });
  }

  async function sdkFiles(
    id: OfflineModelId,
    location: 'installed' | 'previous' | 'staging' | 'legacy',
  ) {
    const [sdk, fs] = await Promise.all([
      modules.loadSdk(),
      modules.loadFileSystem(),
    ]);
    const model = sdk.KittenModel[id];
    const root = `${fs.DocumentDirectoryPath}/KittenTTS`;
    const storageDirectory =
      location === 'legacy' ? root : `${root}/${id}-${location}`;
    const config = { model, storageDirectory, speed: 1 };
    const cache = await sdk.KittenTTS.getModelCacheInfo(config);
    // The pinned SDK exposes model paths but its phonemizer cache paths are private.
    // Supplying these two local files prevents create() from repairing via the network.
    const rulesPath = `${storageDirectory}/CEPhonemizer/en_rules`;
    const listPath = `${storageDirectory}/CEPhonemizer/en_list`;
    const sizes = await Promise.all(
      [cache.onnxPath, cache.voicesPath, rulesPath, listPath].map(
        async path => {
          if (!(await fs.exists(path))) return 0;
          try {
            return Number((await fs.stat(path)).size);
          } catch (error) {
            // A concurrent atomic promotion may rename the installed directory
            // between exists/stat. Treat only a vanished file as a cache miss.
            if (
              typeof error === 'object' &&
              error !== null &&
              'code' in error &&
              error.code === 'ENOENT'
            )
              return 0;
            throw error;
          }
        },
      ),
    );
    return {
      sdk,
      fs,
      config,
      cache,
      rulesPath,
      listPath,
      sizes,
      location,
      ready: sizes.every(size => size > 0),
    };
  }

  async function installedFiles(id: OfflineModelId) {
    const current = await sdkFiles(id, 'installed');
    if (current.ready) return current;
    const previous = await sdkFiles(id, 'previous');
    if (previous.ready) return previous;
    const legacy = await sdkFiles(id, 'legacy');
    return legacy.ready || legacy.sizes[0] + legacy.sizes[1] > 0
      ? legacy
      : current;
  }

  async function createEngine(files: Awaited<ReturnType<typeof sdkFiles>>) {
    const { sdk, config, cache, rulesPath, listPath, ready } = files;
    const capability = resolveOfflineCapability({
      enabledInBuild: true,
      supportedOnDevice: Platform.OS === 'ios' || Platform.OS === 'android',
      resource: ready ? 'ready' : 'missing',
    });
    if (!capability.supportedOnDevice) return audioFailure('unavailable');
    if (!capability.canInfer) return audioFailure('offlineModelMissing');

    const phonemizer = new sdk.CEPhonemizer({ rulesPath, listPath });
    try {
      const value = await sdk.KittenTTS.create({
        ...config,
        modelFiles: { onnxPath: cache.onnxPath, voicesPath: cache.voicesPath },
        phonemizer,
      });
      return success(value);
    } catch {
      phonemizer.dispose();
      return audioFailure('offlineModelInvalid');
    }
  }

  async function disposeEngine() {
    if (disposal) return disposal;
    clearTimeout(idleTimer);
    idleTimer = undefined;
    memoryWarning?.remove();
    memoryWarning = undefined;
    const unregister = releaseResident;
    releaseResident = undefined;
    const previous = engine;
    engine = undefined;
    if (!previous) {
      unregister?.();
      return;
    }
    disposal = Promise.resolve().then(async () => {
      await previous.value.dispose();
    });
    try {
      await disposal;
    } finally {
      unregister?.();
      disposal = undefined;
    }
  }

  function releaseAfterIdle() {
    clearTimeout(idleTimer);
    if (!engine) return;
    const idleEngine = engine;
    const timer = setTimeout(() => {
      // Enqueue with the SDK's existing lock so disposal cannot race a generate call.
      void enqueue(async () => {
        if (engine === idleEngine && idleTimer === timer) await disposeEngine();
        return success(undefined);
      });
    }, idleEngineTimeoutMs);
    idleTimer = timer;
  }

  async function open(id: OfflineModelId) {
    if (engine?.model === id) return success(engine.value);
    const files = await installedFiles(id);
    if (!files.ready) return audioFailure('offlineModelMissing');
    await disposeEngine();
    const next = await createEngine(files);
    if (next.kind === 'right') {
      const resident = { model: id, value: next.value };
      engine = resident;
      releaseResident = offlineInference.retain(engineOwner, disposeEngine);
      memoryWarning = AppState.addEventListener('memoryWarning', () => {
        void enqueue(async () => {
          if (engine === resident) await disposeEngine();
          return success(undefined);
        });
      });
    }
    return next;
  }

  async function removeDirectory(
    fs: typeof import('react-native-fs'),
    path: string,
  ) {
    if (await fs.exists(path)) await fs.unlink(path);
  }

  return {
    // Installed-cache metadata must stay readable during a transfer. Settings
    // reopens while onboarding downloads; queuing this read behind network I/O
    // would hide the catalog and its cancel controls until the download ended.
    models: async () => {
      try {
        const models = await Promise.all(
          offlineModels.map(async (id, index) => {
            const { sdk, config, sizes, ready, location } =
              await installedFiles(id);
            // New installs carry their own dictionary. Older installs share one.
            const legacy =
              index === 0 ? await sdkFiles(id, 'legacy') : undefined;
            return {
              id,
              name: sdk.modelDisplayName(config.model),
              downloadBytes: sdk.approximateDownloadBytes(config.model),
              modelBytes: sizes[0] + sizes[1],
              phonemizerBytes:
                (location === 'legacy' ? 0 : sizes[2] + sizes[3]) +
                (legacy ? legacy.sizes[2] + legacy.sizes[3] : 0),
              installed: ready,
            };
          }),
        );
        return success(models);
      } catch {
        return audioFailure('unavailable');
      }
    },
    install: (id, repair, onProgress, signal) =>
      enqueue(async () => {
        const current = await installedFiles(id);
        const staging = await sdkFiles(id, 'staging');
        const { sdk, fs, config } = staging;
        if (current.ready && !repair) return success(undefined);
        await removeDirectory(fs, config.storageDirectory);
        const { freeSpace } = await fs.getFSInfo();
        // Download files land beside the cache before promotion. Leave capacity for both.
        if (freeSpace < sdk.approximateDownloadBytes(config.model) * 2) {
          return audioFailure('offlineStorageFull');
        }
        try {
          const downloaded = await offlineModelDownloads.run(
            active =>
              downloadAssets({
                fs,
                model: config.model,
                onnxPath: staging.cache.onnxPath,
                voicesPath: staging.cache.voicesPath,
                storageDirectory: config.storageDirectory,
                maximumBytes: Math.min(
                  200 * 1024 * 1024,
                  sdk.approximateDownloadBytes(config.model) * 2,
                ),
                signal: active,
                onProgress,
              }),
            signal,
          );
          if (downloaded.kind !== 'completed')
            return audioFailure(
              downloaded.kind === 'canceled'
                ? 'offlineDownloadCancelled'
                : 'offlineDownloadBusy',
            );
          // Keep the working files on disk while validating. Opening a
          // candidate must not hold two ONNX sessions in memory.
          const verification = await offlineInference.run(
            async () => {
              await disposeEngine();
              const verified = await createEngine(
                await sdkFiles(id, 'staging'),
              );
              if (verified.kind === 'right') await verified.value.dispose();
              return verified;
            },
            signal,
            engineOwner,
          );
          if (verification.kind !== 'completed')
            return audioFailure(
              verification.kind === 'canceled'
                ? 'offlineDownloadCancelled'
                : 'offlineBusy',
            );
          const verified = verification.value;
          if (verified.kind === 'left') return verified;

          if (signal?.aborted) return audioFailure('offlineDownloadCancelled');
          const installed = await sdkFiles(id, 'installed');
          const previous = await sdkFiles(id, 'previous');
          const legacy = await sdkFiles(id, 'legacy');
          const destination = installed.config.storageDirectory;
          const recovery = previous.config.storageDirectory;
          // An empty cache also resolves to the installed path on first use.
          if (current.location === 'installed' && current.ready) {
            await removeDirectory(fs, recovery);
            await fs.moveFile(destination, recovery);
          } else {
            await removeDirectory(fs, destination);
          }
          if (signal?.aborted) return audioFailure('offlineDownloadCancelled');
          // If the app stops between these renames, installedFiles opens the
          // previous model (or the original SDK cache) on the next launch.
          await fs.moveFile(config.storageDirectory, destination);
          // Reclaim replaced files after promotion. Removal or the next repair can retry cleanup.
          await Promise.allSettled([
            removeDirectory(fs, recovery),
            // First install has no legacy directory for the SDK to clean up.
            fs.exists(legacy.cache.directory).then(exists => {
              if (exists) return sdk.KittenTTS.clearModelCache(legacy.config);
            }),
          ]);
          return success(undefined);
        } catch (error) {
          return audioFailure(
            error instanceof KittenDownloadFailure
              ? error.code
              : 'offlineDownloadFailed',
          );
        } finally {
          await removeDirectory(fs, config.storageDirectory).catch(
            () => undefined,
          );
        }
      }),
    prepare: id =>
      enqueue(async () => {
        const result = await offlineInference.run(
          async active => {
            try {
              const ready = await open(id);
              return ready.kind === 'left' ? ready : success(undefined);
            } finally {
              if (active.aborted) await disposeEngine();
              else releaseAfterIdle();
            }
          },
          undefined,
          engineOwner,
        );
        return result.kind === 'completed'
          ? result.value
          : audioFailure(
              result.kind === 'canceled' ? 'cancelled' : 'offlineBusy',
            );
      }),
    remove: id =>
      enqueue(async () => {
        const legacy = await sdkFiles(id, 'legacy');
        if (engine?.model === id) await disposeEngine();
        await legacy.sdk.KittenTTS.clearModelCache(legacy.config);
        for (const location of ['staging', 'previous', 'installed'] as const) {
          const { fs, config } = await sdkFiles(id, location);
          await removeDirectory(fs, config.storageDirectory);
        }
        return success(undefined);
      }),
    synthesize(config, text, signal, priority) {
      return enqueue(async () => {
        if (signal.aborted) return audioFailure('cancelled');
        if (!text.trim()) return audioFailure('offlineInvalidText');
        const generated = await offlineInference.run(
          async active => {
            try {
              const ready = await open(config.model);
              if (ready.kind === 'left') return ready;
              if (active.aborted) return audioFailure('cancelled');
              const { KittenVoice } = await modules.loadSdk();
              if (active.aborted) return audioFailure('cancelled');
              const result = await ready.value.generate(
                text,
                KittenVoice[config.voice],
                1,
              );
              return active.aborted
                ? audioFailure('cancelled')
                : success(result.wavData());
            } catch {
              return audioFailure('offlineModelInvalid');
            } finally {
              if (active.aborted) await disposeEngine();
              else releaseAfterIdle();
            }
          },
          signal,
          engineOwner,
        );
        return generated.kind === 'completed'
          ? generated.value
          : audioFailure(
              generated.kind === 'canceled' ? 'cancelled' : 'offlineBusy',
            );
      }, priority);
    },
    async hasAudioSpace(bytes) {
      try {
        const { getFSInfo } = await modules.loadFileSystem();
        const { freeSpace } = await getFSInfo();
        return success(freeSpace >= bytes);
      } catch {
        return audioFailure('storage');
      }
    },
  };
}
