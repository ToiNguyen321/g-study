import nativeMedia from '@/specs/NativeGStudyMedia';
import type { SecureDictionaryDownload } from './dictionary-files';

/** Native transport validates each GitHub HTTPS redirect, bounds streaming and exposes cancellation. */
export const downloadDictionarySecurely: SecureDictionaryDownload = async (
  url,
  destination,
  maxBytes,
  progress,
  signal,
) => {
  if (!nativeMedia || signal.aborted)
    throw new Error('Dictionary download unavailable.');
  const media = nativeMedia;
  const fs = await import('react-native-fs');
  let active = true;
  const cancel = () => {
    media.cancelDictionaryDownload().catch(() => {});
  };
  signal.addEventListener('abort', cancel);
  const timer = setInterval(() => {
    fs.stat(destination)
      .then(value => {
        if (active) progress(Math.min(maxBytes, Number(value.size)));
      })
      .catch(() => {});
  }, 500);
  try {
    if (signal.aborted) throw new Error('Dictionary download canceled.');
    const task = media.downloadDictionary(url, destination, maxBytes);
    if (signal.aborted) cancel();
    await task;
    const finalSize = Number((await fs.stat(destination)).size);
    if (signal.aborted) throw new Error('Dictionary download canceled.');
    if (active) progress(finalSize);
    if (signal.aborted) throw new Error('Dictionary download canceled.');
  } finally {
    active = false;
    clearInterval(timer);
    signal.removeEventListener('abort', cancel);
  }
};
