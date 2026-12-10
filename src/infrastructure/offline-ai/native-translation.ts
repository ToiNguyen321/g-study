import nativeMedia from '@/specs/NativeGStudyMedia';
import { AppState, Platform } from 'react-native';

import {
  offlineTranslationFailure,
  offlineTranslationInputLimit,
  offlineTranslationOutputLimit,
  offlineTranslationPair,
} from '@/domain/services/offline-translation';
import type {
  OfflineTranslationError,
  OfflineTranslationRuntime,
  OfflineTranslationResult,
  OfflineTranslationStatus,
} from '@/domain/services/offline-translation';
import nativeTranslation from '@/specs/NativeGStudyTranslation';
import type { Spec } from '@/specs/NativeGStudyTranslation';

import { offlineInference } from './inference';
import { offlineModelDownloads } from './model-pack';

const owner = 'mlkit-translation';
const success = <T>(value: T) => ({ kind: 'right', value } as const);
const sdkErrors: readonly OfflineTranslationError['code'][] = [
  'unsupported',
  'wifiRequired',
  'networkUnavailable',
  'modelMissing',
  'busy',
  'invalidInput',
  'tooLong',
  'invalidResponse',
];

function failure(error: unknown, fallback: OfflineTranslationError['code']) {
  const code =
    error && typeof error === 'object' && 'code' in error ? error.code : null;
  return offlineTranslationFailure(
    sdkErrors.find(value => value === code) ?? fallback,
  );
}

function leaseFailure(kind: 'busy' | 'canceled') {
  return offlineTranslationFailure(kind === 'canceled' ? 'cancelled' : 'busy');
}

/** Maps SDK lifecycle and serializes local inference. Interactive requests take the next
 * sentence boundary ahead of article work. SDK downloads cannot be canceled reliably,
 * so SDK-owned downloads are tracked independently of app-owned file writers.
 * A bounded/stoppable UI wait never pretends to cancel the SDK's transfer.
 */
export function createNativeTranslationRuntime(
  native: Spec | null,
): OfflineTranslationRuntime {
  let generation = 0;
  let managing = false;
  let sdkDownload: Promise<void> | null = null;
  let sdkAllowsCellular: boolean | null = null;
  let downloadNeedsRestart = false;
  let lastDownloadProgressAt = 0;
  let lastDownloadBytes = 0;
  let downloadStartedAt: number | undefined;
  let waitingDownload: AbortController | null = null;
  let operation: 'downloading' | 'removing' | null = null;
  const listeners = new Set<() => void>();
  function setOperation(next: typeof operation) {
    operation = next;
    listeners.forEach(listener => listener());
  }
  let running = false;
  const interactive: (() => Promise<void>)[] = [];
  const article: (() => Promise<void>)[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unregister: (() => void) | undefined;
  let memory: ReturnType<typeof AppState.addEventListener> | undefined;
  let closing: Promise<void> | undefined;

  async function close() {
    if (closing) return closing;
    clearTimeout(timer);
    timer = undefined;
    closing = Promise.resolve().then(() => native?.close());
    try {
      await closing;
      unregister?.();
      unregister = undefined;
      memory?.remove();
      memory = undefined;
    } finally {
      closing = undefined;
    }
  }

  function retain() {
    unregister ??= offlineInference.retain(owner, close);
    memory ??= AppState.addEventListener('memoryWarning', () => {
      // Active work is fenced by the coordinator and closes in its finally block.
      if (!running) void close().catch(() => {});
    });
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!running) void close().catch(() => {});
    }, 30_000);
  }

  async function drain() {
    if (running) return;
    running = true;
    try {
      let next = interactive.shift() ?? article.shift();
      while (next) {
        clearTimeout(timer);
        await next();
        next = interactive.shift() ?? article.shift();
      }
    } finally {
      running = false;
    }
  }

  const runtime: OfflineTranslationRuntime = {
    available: !!native && (Platform.OS === 'ios' || Platform.OS === 'android'),
    operation: () => operation,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    cacheGeneration: () => generation,
    async status() {
      if (!native || !runtime.available)
        return success({ supported: false, ready: false, model: null });
      try {
        const observedDownload = sdkDownload;
        const json = await native.status();
        if (json.length > 1024)
          return offlineTranslationFailure('invalidResponse');
        const value: unknown = JSON.parse(json);
        if (
          !value ||
          typeof value !== 'object' ||
          !('supported' in value) ||
          typeof value.supported !== 'boolean' ||
          !('ready' in value) ||
          typeof value.ready !== 'boolean' ||
          !('model' in value) ||
          !(
            value.model === null ||
            (typeof value.model === 'string' &&
              value.model.length > 0 &&
              value.model.length <= 256)
          ) ||
          (value.ready && (!value.supported || !value.model))
        ) {
          return offlineTranslationFailure('invalidResponse');
        }
        const status: OfflineTranslationStatus = {
          supported: value.supported,
          ready: value.ready,
          model: value.model,
        };
        if (sdkDownload && downloadStartedAt !== undefined) {
          status.downloadStartedAt = downloadStartedAt;
        }
        if (
          'downloadState' in value &&
          (value.downloadState === 'preparing' ||
            value.downloadState === 'installing' ||
            value.downloadState === 'waitingForWifi' ||
            value.downloadState === 'waitingForNetwork' ||
            value.downloadState === 'downloading')
        ) {
          status.downloadState = value.downloadState;
        }
        if (
          'downloadProgress' in value &&
          value.downloadProgress &&
          typeof value.downloadProgress === 'object'
        ) {
          const progress = value.downloadProgress;
          if (
            'completed' in progress &&
            'total' in progress &&
            'unit' in progress &&
            typeof progress.completed === 'number' &&
            Number.isSafeInteger(progress.completed) &&
            progress.completed >= 0 &&
            typeof progress.total === 'number' &&
            Number.isSafeInteger(progress.total) &&
            progress.total > 0 &&
            progress.completed <= progress.total &&
            (progress.unit === 'bytes' || progress.unit === 'units')
          ) {
            status.downloadProgress = {
              completed: progress.completed,
              total: progress.total,
              unit: progress.unit,
            };
            if (
              sdkDownload &&
              sdkDownload === observedDownload &&
              progress.completed > lastDownloadBytes
            ) {
              lastDownloadBytes = progress.completed;
              lastDownloadProgressAt = Date.now();
            }
          }
        }
        return success(status);
      } catch (error) {
        return failure(error, 'modelError');
      }
    },
    stopDownloadWait() {
      waitingDownload?.abort();
    },
    async download(allowCellular) {
      if (!native || !runtime.available)
        return offlineTranslationFailure('unsupported');
      if (managing || running) return offlineTranslationFailure('busy');
      managing = true;
      let started = false;
      const controller = new AbortController();
      waitingDownload = controller;
      try {
        // The SDK's durable model registry survives process/runtime recreation.
        // Reopening Reader must not turn an installed model into another transfer.
        const installed = await runtime.status();
        if (controller.signal.aborted)
          return offlineTranslationFailure('downloadWaitStopped');
        if (installed.kind === 'left') return installed;
        if (!installed.value.supported)
          return offlineTranslationFailure('unsupported');
        if (installed.value.ready) return success(undefined);
        started = true;
        generation++;
        setOperation('downloading');
        if (
          typeof nativeMedia?.getLearningConnectivity === 'function' &&
          !(await nativeMedia.getLearningConnectivity())
        )
          return offlineTranslationFailure('networkUnavailable');
        if (controller.signal.aborted)
          return offlineTranslationFailure('downloadWaitStopped');
        const restart =
          !!sdkDownload &&
          (downloadNeedsRestart || sdkAllowsCellular !== allowCellular) &&
          Platform.OS === 'android' &&
          typeof native.restartDownload === 'function';
        if (!sdkDownload || restart) {
          if (!restart) {
            await close();
            if (controller.signal.aborted)
              return offlineTranslationFailure('downloadWaitStopped');
          }
          const transfer = restart
            ? native.restartDownload(allowCellular)
            : native.download(allowCellular);
          sdkDownload = transfer;
          sdkAllowsCellular = allowCellular;
          downloadNeedsRestart = false;
          downloadStartedAt = Date.now();
          lastDownloadProgressAt = downloadStartedAt;
          lastDownloadBytes = 0;
          // Native repair settles the previous SDK task. Its late completion
          // cannot clear the new request, which remains the sole active flight.
          transfer
            .finally(() => {
              if (sdkDownload === transfer) {
                sdkDownload = null;
                sdkAllowsCellular = null;
              }
              listeners.forEach(listener => listener());
            })
            .catch(() => {});
        }
        const transfer = sdkDownload;
        return await new Promise<OfflineTranslationResult<void>>(resolve => {
          let settled = false;
          let progressPoll: ReturnType<typeof setInterval> | undefined;
          let polling = false;
          const finish = (result: OfflineTranslationResult<void>) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            clearInterval(progressPoll);
            network?.remove();
            controller.signal.removeEventListener('abort', stopped);
            resolve(result);
          };
          const stopped = () =>
            finish(offlineTranslationFailure('downloadWaitStopped'));
          // Bound inactivity, not total transfer duration: measured forward
          // progress keeps a slow healthy download alive beyond two minutes.
          let timeout: ReturnType<typeof setTimeout>;
          const checkProgress = () => {
            const remaining = 120_000 - (Date.now() - lastDownloadProgressAt);
            if (remaining > 0) {
              timeout = setTimeout(checkProgress, remaining);
            } else {
              downloadNeedsRestart = true;
              finish(offlineTranslationFailure('downloadTimeout'));
            }
          };
          timeout = setTimeout(checkProgress, 120_000);
          let network: { remove(): void } | undefined;
          controller.signal.addEventListener('abort', stopped, { once: true });
          network = nativeMedia?.onLearningConnectivity?.(({ online }) => {
            if (!online)
              finish(offlineTranslationFailure('networkUnavailable'));
          });
          if (settled) network?.remove();
          else {
            // Task-owned sampling survives modal/screen unmount. Never let a
            // healthy hidden transfer time out because its UI stopped polling.
            progressPoll = setInterval(() => {
              if (polling || settled) return;
              polling = true;
              runtime
                .status()
                .finally(() => {
                  polling = false;
                })
                .catch(() => {});
            }, 5000);
          }
          transfer.then(
            () => finish(success(undefined)),
            error => finish(failure(error, 'downloadFailed')),
          );
        });
      } catch (error) {
        return failure(error, 'downloadFailed');
      } finally {
        waitingDownload = null;
        managing = false;
        if (started) {
          generation++;
          setOperation(null);
        }
      }
    },
    async remove() {
      if (!native || !runtime.available)
        return offlineTranslationFailure('unsupported');
      if (managing || running || sdkDownload)
        return offlineTranslationFailure('busy');
      managing = true;
      generation++;
      setOperation('removing');
      try {
        const transfer = await offlineModelDownloads.run(() =>
          offlineInference.run(
            async () => {
              await close();
              await native.remove();
            },
            undefined,
            owner,
          ),
        );
        if (transfer.kind !== 'completed') return leaseFailure(transfer.kind);
        return transfer.value.kind === 'completed'
          ? success(undefined)
          : leaseFailure(transfer.value.kind);
      } catch (error) {
        return failure(error, 'modelError');
      } finally {
        managing = false;
        generation++;
        setOperation(null);
      }
    },
    translate(input, signal, priority) {
      if (!native || !runtime.available)
        return Promise.resolve(offlineTranslationFailure('unsupported'));
      const pair = offlineTranslationPair(input);
      const sourceText = input.text;
      if (!pair || !sourceText.trim())
        return Promise.resolve(offlineTranslationFailure('invalidInput'));
      if (sourceText.length > offlineTranslationInputLimit)
        return Promise.resolve(offlineTranslationFailure('tooLong'));
      if (managing || interactive.length + article.length >= 32)
        return Promise.resolve(offlineTranslationFailure('busy'));
      return new Promise(resolve => {
        const queue = priority === 'article' ? article : interactive;
        queue.push(async () => {
          if (signal.aborted) {
            resolve(offlineTranslationFailure('cancelled'));
            return;
          }
          try {
            const result = await offlineInference.run(
              async active => {
                try {
                  await closing;
                  const status = await runtime.status();
                  if (active.aborted)
                    return offlineTranslationFailure('cancelled');
                  if (status.kind === 'left') return status;
                  if (!status.value.ready)
                    return offlineTranslationFailure('modelMissing');
                  // Native repeats this check. Never invoke downloadModelIfNeeded here.
                  const text = await native.translate(
                    sourceText,
                    pair.sourceLanguage,
                    pair.targetLanguage,
                  );
                  if (
                    !text.trim() ||
                    text.length > offlineTranslationOutputLimit
                  )
                    return offlineTranslationFailure('invalidResponse');
                  return success(text);
                } finally {
                  if (active.aborted) await close();
                  else retain();
                }
              },
              signal,
              owner,
            );
            resolve(
              result.kind === 'completed'
                ? result.value
                : leaseFailure(result.kind),
            );
          } catch (error) {
            resolve(failure(error, 'modelError'));
          }
        });
        void drain();
      });
    },
  };
  return runtime;
}

/** Optional native module: importing this composition never queries status or initializes ML Kit. */
export const nativeTranslationRuntime = createNativeTranslationRuntime(
  nativeTranslation ?? null,
);
