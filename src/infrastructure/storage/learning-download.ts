import nativeMedia from '@/specs/NativeGStudyMedia';
import {
  assetsRoot,
  relativePath,
  updateLimits,
} from '@/domain/remote-updates/contract';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { encodeUtf8 } from '@/domain/use-cases/backup/sha256';

let sequence = 0;
let tail: Promise<unknown> = Promise.resolve();
/** The two T30 transports share one cancelable native lane, separate from dictionary/model jobs. */
export function runLearningTransfer<T>(
  signal: AbortSignal,
  cap: number,
  timeout: number,
  progress: ((bytes: number) => void) | undefined,
  request: (id: string, media: NonNullable<typeof nativeMedia>) => Promise<T>,
): Promise<T> {
  const work = async () => {
    if (!nativeMedia || signal.aborted) throw new Error('canceled');
    const media = nativeMedia,
      id = `learning_${Date.now()}_${++sequence}`;
    let active = true,
      expired = false;
    const cancel = () => {
      media.cancelLearningTransfer(id).catch(() => {});
    };
    signal.addEventListener('abort', cancel);
    const timer = progress
      ? setInterval(() => {
          media
            .learningTransferBytes(id)
            .then(bytes => {
              if (active && !signal.aborted && bytes > 0)
                progress(Math.min(cap, bytes));
            })
            .catch(() => {});
        }, 250)
      : undefined;
    const deadline = setTimeout(() => {
      expired = true;
      cancel();
    }, timeout);
    try {
      if (signal.aborted) throw new Error('canceled');
      const task = request(id, media);
      if (signal.aborted) cancel();
      const result = await task;
      if (signal.aborted || expired) throw new Error('canceled');
      return result;
    } finally {
      active = false;
      clearTimeout(deadline);
      if (timer) clearInterval(timer);
      signal.removeEventListener('abort', cancel);
    }
  };
  const task = tail.then(work, work);
  tail = task.catch(() => {});
  return task;
}
export const downloadLearningText: RemoteTransport = (
  url,
  cap,
  signal,
  progress,
) => {
  if (
    !url.startsWith(assetsRoot) ||
    !Number.isSafeInteger(cap) ||
    cap < 1 ||
    cap > updateLimits.catalog
  )
    return Promise.reject(new Error('invalid'));
  relativePath(url.slice(assetsRoot.length));
  return runLearningTransfer(
    signal,
    cap,
    15000,
    progress,
    async (id, media) => {
      const raw = await media.downloadLearningText(id, url, cap),
        bytes = encodeUtf8(raw).length;
      if (bytes > cap) throw new Error('tooLarge');
      progress?.(bytes);
      return raw;
    },
  );
};
