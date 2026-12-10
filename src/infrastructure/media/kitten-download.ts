import type { OfflineModelProgress } from '@/domain/entities/audio/offline-tts';
import nativeMedia from '@/specs/NativeGStudyMedia';

type DownloadCode =
  | 'offlineDownloadFailed'
  | 'offlineDownloadCancelled'
  | 'offlineDownloadTimeout'
  | 'offlineNetworkUnavailable';

/** Carries a safe UI code; native errors/URLs never become user-facing messages. */
export class KittenDownloadFailure extends Error {
  constructor(readonly code: DownloadCode) {
    super(code);
  }
}

type FileSystem = {
  mkdir(path: string): Promise<unknown>;
  stat(path: string): Promise<{ size: number | string }>;
};
export type KittenDownloadInput = {
  fs: FileSystem;
  model: string;
  onnxPath: string;
  voicesPath: string;
  storageDirectory: string;
  maximumBytes: number;
  signal?: AbortSignal;
  onProgress: (progress: OfflineModelProgress) => void;
};

const nativeTransfer = {
  online: async () => (await nativeMedia?.getLearningConnectivity()) === true,
  watch: (listener: (online: boolean) => void) =>
    nativeMedia?.onLearningConnectivity(({ online }) => listener(online)),
  async download(url: string, destination: string, maxBytes: number) {
    if (!nativeMedia) throw new KittenDownloadFailure('offlineDownloadFailed');
    await nativeMedia.downloadVoiceModelFile(url, destination, maxBytes);
  },
  cancel: async () => {
    await nativeMedia?.cancelOfflineModelDownload();
  },
};

/**
 * Streams the same four assets as Kitten SDK 1.2.0 into its private staging layout.
 * App-owned native I/O replaces predownload's uncancellable retries. The native
 * writer cancels its socket and enforces timeouts on every redirect; never race
 * its promise and release the shared lease while a writer can still be alive.
 */
export async function downloadKittenAssets(
  input: KittenDownloadInput,
  transfer = nativeTransfer,
) {
  if (input.signal?.aborted)
    throw new KittenDownloadFailure('offlineDownloadCancelled');
  const connected = await transfer.online();
  if (input.signal?.aborted)
    throw new KittenDownloadFailure('offlineDownloadCancelled');
  if (!connected) throw new KittenDownloadFailure('offlineNetworkUnavailable');

  // These URLs/layout mirror the pinned SDK's KittenModel and CEPhonemizer.
  // No deep import into unexported SDK internals and no SDK player is needed.
  const base = `https://huggingface.co/KittenML/${input.model}/resolve/main/`;
  const phonemizer =
    'https://raw.githubusercontent.com/espeak-ng/espeak-ng/59eb19938f12e30881c81d86ce4a7de25414c9f4/dictsource/';
  const assets = [
    { url: base + input.onnxPath.split('/').pop(), path: input.onnxPath },
    { url: base + 'voices.npz', path: input.voicesPath },
    ...['en_rules', 'en_list'].map(name => ({
      url: phonemizer + name,
      path: `${input.storageDirectory}/CEPhonemizer/${name}`,
    })),
  ];
  let failure: DownloadCode | undefined;
  let writing = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const stop = (code: DownloadCode) => {
    if (failure) return;
    failure = code;
    if (writing) transfer.cancel().catch(() => {});
  };
  const resetIdle = () => {
    clearTimeout(idle);
    idle = setTimeout(() => stop('offlineDownloadTimeout'), 30_000);
  };
  const cancel = () => stop('offlineDownloadCancelled');
  input.signal?.addEventListener('abort', cancel, { once: true });
  const network = transfer.watch(online => {
    if (!online) stop('offlineNetworkUnavailable');
  });
  const deadline = setTimeout(() => stop('offlineDownloadTimeout'), 300_000);
  let completed = 0;
  try {
    if (input.signal?.aborted) cancel();
    for (const asset of assets) {
      if (failure) throw new KittenDownloadFailure(failure);
      await input.fs.mkdir(asset.path.slice(0, asset.path.lastIndexOf('/')));
      if (failure) throw new KittenDownloadFailure(failure);
      let received = 0;
      let sampling = false;
      let open = true;
      resetIdle();
      writing = true;
      const timer = setInterval(async () => {
        if (sampling || !open || failure) return;
        sampling = true;
        try {
          const bytes = Number((await input.fs.stat(asset.path)).size);
          if (open && !failure && bytes > received) {
            received = bytes;
            resetIdle();
            input.onProgress({ bytesWritten: completed + received });
          }
        } catch {
          // A connect/redirect can precede the first native file write.
        } finally {
          sampling = false;
        }
      }, 500);
      try {
        await transfer.download(asset.url, asset.path, input.maximumBytes);
      } finally {
        open = false;
        writing = false;
        clearInterval(timer);
      }
      if (failure) throw new KittenDownloadFailure(failure);
      const bytes = Number((await input.fs.stat(asset.path)).size);
      if (
        !Number.isSafeInteger(bytes) ||
        bytes <= 0 ||
        bytes > input.maximumBytes
      )
        throw new KittenDownloadFailure('offlineDownloadFailed');
      completed += bytes;
      input.onProgress({ bytesWritten: completed });
    }
  } catch (error) {
    throw new KittenDownloadFailure(
      failure ??
        (error instanceof KittenDownloadFailure
          ? error.code
          : typeof error === 'object' &&
            error !== null &&
            'code' in error &&
            error.code === 'timeout'
          ? 'offlineDownloadTimeout'
          : 'offlineDownloadFailed'),
    );
  } finally {
    clearTimeout(idle);
    clearTimeout(deadline);
    network?.remove();
    input.signal?.removeEventListener('abort', cancel);
  }
}
