import { downloadKittenAssets } from '../kitten-download';
import { offlineModelDownloads } from '@/infrastructure/offline-ai/model-pack';

jest.mock('@/specs/NativeGStudyMedia', () => null);

function fixture() {
  let network: (online: boolean) => void = () => {};
  const remove = jest.fn();
  const transfer = {
    online: jest.fn(async () => true),
    watch: (listener: typeof network) => {
      network = listener;
      return { remove };
    },
    download: jest.fn<Promise<void>, [string, string, number]>(async () => {}),
    cancel: jest.fn(async () => {}),
  };
  const controller = new AbortController();
  const input = {
    fs: {
      mkdir: jest.fn(async () => {}),
      stat: jest.fn(async () => ({ size: 12 })),
    },
    model: 'kitten-tts-nano-0.8-int8',
    storageDirectory: '/documents/KittenTTS/NanoInt8-staging',
    onnxPath:
      '/documents/KittenTTS/NanoInt8-staging/kitten-tts-nano-0.8-int8/kitten_tts_nano_v0_8.onnx',
    voicesPath:
      '/documents/KittenTTS/NanoInt8-staging/kitten-tts-nano-0.8-int8/voices.npz',
    maximumBytes: 100,
    signal: controller.signal,
    onProgress: jest.fn(),
  };
  return {
    input,
    transfer,
    controller,
    remove,
    network: (online: boolean) => network(online),
  };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('offline preflight rejects before reserving a socket or writing files', async () => {
  const f = fixture();
  f.transfer.online.mockResolvedValue(false);
  await expect(downloadKittenAssets(f.input, f.transfer)).rejects.toMatchObject(
    { code: 'offlineNetworkUnavailable' },
  );
  expect(f.transfer.download).not.toHaveBeenCalled();
  expect(f.input.fs.mkdir).not.toHaveBeenCalled();
});

test.each(['cancel', 'network', 'stall'] as const)(
  '%s stops the native writer, retains its lease until settle, then another download works',
  async reason => {
    const f = fixture();
    let reject!: (error: Error) => void;
    f.transfer.download.mockImplementationOnce(
      () =>
        new Promise((_, fail) => {
          reject = fail;
        }),
    );
    // No new file bytes: the idle deadline must not be kept alive by polling.
    f.input.fs.stat.mockRejectedValue(new Error('No bytes yet'));
    const running = offlineModelDownloads.run(() =>
      downloadKittenAssets(f.input, f.transfer),
    );
    const outcome = running.catch(error => error);
    await jest.advanceTimersByTimeAsync(0);
    expect(f.transfer.download).toHaveBeenCalledTimes(1);
    if (reason === 'cancel') f.controller.abort();
    else if (reason === 'network') f.network(false);
    else await jest.advanceTimersByTimeAsync(30_000);
    expect(f.transfer.cancel).toHaveBeenCalledTimes(1);
    const unrelated = jest.fn(async () => 'next model');
    expect(await offlineModelDownloads.run(unrelated)).toEqual({
      kind: 'busy',
    });
    expect(unrelated).not.toHaveBeenCalled();
    // A real native stop must settle before the owner can release its slot.
    reject(new Error('Native socket stopped'));
    expect(await outcome).toMatchObject({
      code:
        reason === 'cancel'
          ? 'offlineDownloadCancelled'
          : reason === 'network'
          ? 'offlineNetworkUnavailable'
          : 'offlineDownloadTimeout',
    });
    expect(f.remove).toHaveBeenCalledTimes(1);
    expect(await offlineModelDownloads.run(unrelated)).toEqual({
      kind: 'completed',
      value: 'next model',
    });
    expect(jest.getTimerCount()).toBe(0);
  },
);

test('HTTP failure stops the sequence, has no automatic retries and cleans observers', async () => {
  const f = fixture();
  f.transfer.download.mockRejectedValueOnce(new Error('HTTP 403'));
  await expect(downloadKittenAssets(f.input, f.transfer)).rejects.toMatchObject(
    { code: 'offlineDownloadFailed' },
  );
  expect(f.transfer.download).toHaveBeenCalledTimes(1);
  expect(f.remove).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});

test('native connect/read timeout is shown as a download timeout', async () => {
  const f = fixture();
  f.transfer.download.mockRejectedValueOnce({ code: 'timeout' });
  await expect(downloadKittenAssets(f.input, f.transfer)).rejects.toMatchObject(
    { code: 'offlineDownloadTimeout' },
  );
});

test('successful transfer downloads four SDK assets once and reports only observed bytes', async () => {
  const f = fixture();
  await downloadKittenAssets(f.input, f.transfer);
  expect(f.transfer.download).toHaveBeenCalledTimes(4);
  expect(f.transfer.download.mock.calls.map(([url]) => url)).toEqual([
    'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/resolve/main/kitten_tts_nano_v0_8.onnx',
    'https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8/resolve/main/voices.npz',
    'https://raw.githubusercontent.com/espeak-ng/espeak-ng/59eb19938f12e30881c81d86ce4a7de25414c9f4/dictsource/en_rules',
    'https://raw.githubusercontent.com/espeak-ng/espeak-ng/59eb19938f12e30881c81d86ce4a7de25414c9f4/dictsource/en_list',
  ]);
  expect(f.input.onProgress).toHaveBeenLastCalledWith({ bytesWritten: 48 });
  expect(f.remove).toHaveBeenCalledTimes(1);
  expect(jest.getTimerCount()).toBe(0);
});
