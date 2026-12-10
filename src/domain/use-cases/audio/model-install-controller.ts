import type {
  OfflineModelId,
  OfflineModelProgress,
} from '@/domain/entities/audio/offline-tts';
import type {
  AudioFailure,
  AudioResult,
} from '@/domain/entities/audio/sample-audio';
import { audioFailure } from '@/domain/entities/audio/sample-audio';
import type { OfflineSpeechProvider } from '@/domain/services/offline-tts-ports';

type Snapshot = {
  model: OfflineModelId | null;
  progress: OfflineModelProgress | null;
  cancelling: boolean;
  error: AudioFailure | null;
};

/**
 * Owns the model transfer across onboarding/Settings lifetimes. Reopening a screen
 * joins the same confirmed transfer and can cancel it; unmounting never abandons
 * native I/O or releases the maintenance lock before that I/O settles.
 */
export function createModelInstallController(
  perform: OfflineSpeechProvider['install'],
) {
  let snapshot: Snapshot = {
    model: null,
    progress: null,
    cancelling: false,
    error: null,
  };
  const observers = new Set<() => void>();
  let active: {
    model: OfflineModelId;
    repair: boolean;
    controller: AbortController;
    progress: Set<(value: OfflineModelProgress) => void>;
    promise: Promise<AudioResult<void>>;
  } | null = null;
  const publish = (next: Snapshot) => {
    snapshot = next;
    observers.forEach(listener => listener());
  };
  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      observers.add(listener);
      return () => {
        observers.delete(listener);
      };
    },
    clearError() {
      if (snapshot.error) publish({ ...snapshot, error: null });
    },
    cancel() {
      if (!active || snapshot.cancelling) return;
      publish({ ...snapshot, cancelling: true });
      active.controller.abort();
    },
    install(
      id: OfflineModelId,
      repair: boolean,
      onProgress: (value: OfflineModelProgress) => void,
    ): Promise<AudioResult<void>> {
      if (active) {
        if (active.model !== id || active.repair !== repair)
          return Promise.resolve(audioFailure('offlineDownloadBusy'));
        const request = active;
        request.progress.add(onProgress);
        if (snapshot.progress) onProgress(snapshot.progress);
        return request.promise.finally(() =>
          request.progress.delete(onProgress),
        );
      }
      const controller = new AbortController();
      const progress = new Set([onProgress]);
      publish({ model: id, progress: null, cancelling: false, error: null });
      const promise = Promise.resolve().then(
        async (): Promise<AudioResult<void>> => {
          let result: AudioResult<void>;
          try {
            result = await perform(
              id,
              repair,
              value => {
                if (controller.signal.aborted) return;
                publish({ ...snapshot, progress: value });
                progress.forEach(listener => listener(value));
              },
              controller.signal,
            );
          } catch {
            result = audioFailure('offlineDownloadFailed');
          }
          active = null;
          publish({
            model: null,
            progress: null,
            cancelling: false,
            error: result.kind === 'left' ? result.error : null,
          });
          return result;
        },
      );
      active = { model: id, repair, controller, progress, promise };
      return promise;
    },
  };
}
