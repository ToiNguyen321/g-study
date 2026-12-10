import { offlineModelDownloads } from '../model-pack';
import { AppState, Platform } from 'react-native';
import { createNativeTranslationRuntime } from '../native-translation';
import type { Spec } from '@/specs/NativeGStudyTranslation';

let mockConnected = true;
const mockNetworkListeners = new Set<(event: { online: boolean }) => void>();
jest.mock('@/specs/NativeGStudyMedia', () => ({
  getLearningConnectivity: async () => mockConnected,
  onLearningConnectivity: (listener: (event: { online: boolean }) => void) => {
    mockNetworkListeners.add(listener);
    return {
      remove: () => {
        mockNetworkListeners.delete(listener);
      },
    };
  },
}));
beforeEach(() => {
  mockConnected = true;
});
afterEach(() => {
  expect(mockNetworkListeners.size).toBe(0);
});

test('an uninterruptible translation retains the slot and interactive work precedes queued article work', async () => {
  jest.useFakeTimers();
  let finish!: (text: string) => void;
  let notifyStarted!: () => void;
  const started = new Promise<void>(resolve => {
    notifyStarted = resolve;
  });
  const calls: string[] = [];
  const native: Spec = {
    status: async () =>
      JSON.stringify({ supported: true, ready: true, model: 'fixture-sdk' }),
    download: jest.fn(async () => {}),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    close: jest.fn(async () => {}),
    translate: async text => {
      calls.push(text);
      if (text === 'first')
        return new Promise<string>(resolve => {
          finish = resolve;
          notifyStarted();
        });
      return `Translated ${text}`;
    },
  };
  try {
    const runtime = createNativeTranslationRuntime(native);
    const controller = new AbortController();
    const input = { sourceLanguage: 'en', targetLanguage: 'vi' };
    const first = runtime.translate(
      { ...input, text: 'first' },
      controller.signal,
      'article',
    );
    await started;
    controller.abort();
    const background = runtime.translate(
      { ...input, text: 'article' },
      new AbortController().signal,
      'article',
    );
    const interactive = runtime.translate(
      { ...input, text: 'interactive' },
      new AbortController().signal,
      'interactive',
    );
    expect(calls).toEqual(['first']);
    finish('stale output');
    await expect(first).resolves.toMatchObject({
      error: { code: 'cancelled' },
    });
    await expect(interactive).resolves.toMatchObject({
      value: 'Translated interactive',
    });
    await expect(background).resolves.toMatchObject({
      value: 'Translated article',
    });
    expect(calls).toEqual(['first', 'interactive', 'article']);
    expect(native.download).not.toHaveBeenCalled();
  } finally {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});

// Foreground is an explicit native boundary condition; RN Jest supplies an unknown state.
let previousAppState: typeof AppState.currentState;
beforeEach(() => {
  previousAppState = AppState.currentState;
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = previousAppState;
});

test('an installed SDK model is reused after runtime recreation and idle release without another download', async () => {
  jest.useFakeTimers();
  let ready = false;
  const native: Spec = {
    status: async () =>
      JSON.stringify({ supported: true, ready, model: 'durable-vi' }),
    download: jest.fn(async () => {
      ready = true;
    }),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {
      ready = false;
    }),
    close: jest.fn(async () => {}),
    translate: jest.fn(async () => 'Xin chào.'),
  };
  try {
    const first = createNativeTranslationRuntime(native);
    expect(await first.download(false)).toMatchObject({ kind: 'right' });
    const reopened = createNativeTranslationRuntime(native);
    expect(await reopened.download(false)).toMatchObject({ kind: 'right' });
    expect(
      await reopened.translate(
        { text: 'Hello.', sourceLanguage: 'en', targetLanguage: 'vi' },
        new AbortController().signal,
        'interactive',
      ),
    ).toMatchObject({ value: 'Xin chào.' });
    jest.runOnlyPendingTimers();
    await Promise.resolve();
    expect(native.download).toHaveBeenCalledTimes(1);
    expect(native.remove).not.toHaveBeenCalled();
    expect(ready).toBe(true);
  } finally {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});

test('accepts measured SDK progress and ignores invalid optional telemetry', async () => {
  const status = jest.fn();
  const native = { status } as unknown as Spec;
  const runtime = createNativeTranslationRuntime(native);
  const base = { supported: true, ready: false, model: 'fixture' };
  for (const unit of ['bytes', 'units']) {
    status.mockResolvedValue(
      JSON.stringify({
        ...base,
        downloadProgress: { completed: 64, total: 128, unit },
      }),
    );
    await expect(runtime.status()).resolves.toMatchObject({
      kind: 'right',
      value: { downloadProgress: { completed: 64, total: 128, unit } },
    });
  }
  for (const progress of [
    { completed: 129, total: 128, unit: 'bytes' },
    { completed: 1, total: 0, unit: 'units' },
    { completed: -1, total: 128, unit: 'bytes' },
    { completed: 1, total: 128, unit: 'unknown' },
  ]) {
    status.mockResolvedValue(
      JSON.stringify({ ...base, downloadProgress: progress }),
    );
    expect(await runtime.status()).toEqual({ kind: 'right', value: base });
  }
});

test('Wi-Fi-required failure releases the transfer slot and allows an explicit mobile retry', async () => {
  let ready = false;
  const native: Spec = {
    status: async () =>
      JSON.stringify({ supported: true, ready, model: 'fixture-sdk' }),
    download: jest.fn(async allowCellular => {
      if (!allowCellular) throw { code: 'wifiRequired' };
      ready = true;
    }),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  const runtime = createNativeTranslationRuntime(native);
  await expect(runtime.download(false)).resolves.toEqual({
    kind: 'left',
    error: { code: 'wifiRequired' },
  });
  expect(runtime.operation()).toBeNull();
  expect(native.download).toHaveBeenCalledTimes(1);
  await expect(runtime.download(true)).resolves.toEqual({
    kind: 'right',
    value: undefined,
  });
  expect(native.download).toHaveBeenLastCalledWith(true);
  expect(runtime.operation()).toBeNull();
});

test('an SDK download never blocks unrelated app-managed model transfers, stop-waiting is honest and retry rejoins the same SDK task', async () => {
  let complete!: () => void;
  const sdkTask = new Promise<void>(resolve => {
    complete = resolve;
  });
  let announceStart!: () => void;
  const started = new Promise<void>(resolve => {
    announceStart = resolve;
  });
  const native = {
    status: async () =>
      JSON.stringify({ supported: true, ready: false, model: 'fixture-vi' }),
    download: jest.fn(() => {
      announceStart();
      return sdkTask;
    }),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  const runtime = createNativeTranslationRuntime(native);
  const waiting = runtime.download(true);
  await started;
  expect(native.download).toHaveBeenCalledTimes(1);
  expect(await offlineModelDownloads.run(async () => 'voice model')).toEqual({
    kind: 'completed',
    value: 'voice model',
  });
  runtime.stopDownloadWait?.();
  expect(await waiting).toEqual({
    kind: 'left',
    error: { code: 'downloadWaitStopped' },
  });
  const resumed = new Promise<void>(resolve => {
    const unsubscribe = runtime.subscribe(() => {
      if (runtime.operation() === 'downloading') {
        unsubscribe();
        resolve();
      }
    });
  });
  const again = runtime.download(true);
  await resumed;
  expect(native.download).toHaveBeenCalledTimes(1);
  complete();
  expect(await again).toEqual({ kind: 'right', value: undefined });
  expect(native.download).toHaveBeenCalledTimes(1);
});

test('SDK wait times out without falsely cancelling its task or holding another model slot', async () => {
  jest.useFakeTimers();
  let complete!: () => void;
  const sdkTask = new Promise<void>(resolve => {
    complete = resolve;
  });
  const native = {
    status: async () =>
      JSON.stringify({ supported: true, ready: false, model: 'fixture-vi' }),
    download: jest.fn(() => sdkTask),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  try {
    const runtime = createNativeTranslationRuntime(native);
    const waiting = runtime.download(true);
    await jest.advanceTimersByTimeAsync(120_000);
    expect(await waiting).toEqual({
      kind: 'left',
      error: { code: 'downloadTimeout' },
    });
    expect(runtime.operation()).toBeNull();
    expect(await offlineModelDownloads.run(async () => 'next')).toEqual({
      kind: 'completed',
      value: 'next',
    });
    complete();
    await Promise.resolve();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});

test('an offline device never starts the SDK download', async () => {
  mockConnected = false;
  const native = {
    status: async () =>
      JSON.stringify({ supported: true, ready: false, model: 'fixture-vi' }),
    download: jest.fn(async () => {}),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  const runtime = createNativeTranslationRuntime(native);
  expect(await runtime.download(true)).toEqual({
    kind: 'left',
    error: { code: 'networkUnavailable' },
  });
  expect(native.download).not.toHaveBeenCalled();
});

test('losing connectivity ends the visible SDK wait without blocking another model or claiming native cancellation', async () => {
  let announceStart!: () => void;
  const started = new Promise<void>(resolve => {
    announceStart = resolve;
  });
  let complete!: () => void;
  const sdkTask = new Promise<void>(resolve => {
    complete = resolve;
  });
  const native = {
    status: async () =>
      JSON.stringify({ supported: true, ready: false, model: 'fixture-vi' }),
    download: jest.fn(() => {
      announceStart();
      return sdkTask;
    }),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  const runtime = createNativeTranslationRuntime(native);
  const pending = runtime.download(true);
  await started;
  mockNetworkListeners.forEach(listener => listener({ online: false }));
  expect(await pending).toEqual({
    kind: 'left',
    error: { code: 'networkUnavailable' },
  });
  expect(await offlineModelDownloads.run(async () => 'another model')).toEqual({
    kind: 'completed',
    value: 'another model',
  });
  complete();
  await Promise.resolve();
});

for (const reason of ['timeout', 'network-policy'] as const) {
  test(`Android retry repairs a ${reason} SDK request and fences its late callback`, async () => {
    jest.useFakeTimers();
    const previous = Platform.OS;
    Platform.OS = 'android';
    let rejectOld!: (error: unknown) => void;
    let finishNew!: () => void;
    const oldTask = new Promise<void>((_, reject) => {
      rejectOld = reject;
    });
    const newTask = new Promise<void>(resolve => {
      finishNew = resolve;
    });
    const native: Spec = {
      status: async () =>
        JSON.stringify({ supported: true, ready: false, model: 'fixture-vi' }),
      download: jest.fn(() => oldTask),
      restartDownload: jest.fn(() => newTask),
      remove: jest.fn(async () => {}),
      translate: jest.fn(async () => 'fixture'),
      close: jest.fn(async () => {}),
    };
    try {
      const runtime = createNativeTranslationRuntime(native);
      const first = runtime.download(reason === 'timeout');
      await jest.advanceTimersByTimeAsync(0);
      if (reason === 'timeout') await jest.advanceTimersByTimeAsync(120_000);
      else runtime.stopDownloadWait?.();
      expect((await first).kind).toBe('left');
      const retry = runtime.download(true);
      await jest.advanceTimersByTimeAsync(0);
      expect(native.restartDownload).toHaveBeenCalledWith(true);
      // SDK repair cancels the old request; its callback must not release the new flight.
      rejectOld({ code: 'cancelled' });
      await jest.advanceTimersByTimeAsync(0);
      expect(runtime.operation()).toBe('downloading');
      expect(native.remove).not.toHaveBeenCalled();
      finishNew();
      expect(await retry).toEqual({ kind: 'right', value: undefined });
      expect(runtime.operation()).toBeNull();
    } finally {
      Platform.OS = previous;
      jest.runOnlyPendingTimers();
      jest.useRealTimers();
    }
  });
}

test('measured byte progress keeps a healthy SDK transfer alive beyond two minutes', async () => {
  jest.useFakeTimers();
  let bytes = 0;
  let finish!: () => void;
  const task = new Promise<void>(resolve => {
    finish = resolve;
  });
  const native: Spec = {
    status: async () =>
      JSON.stringify({
        supported: true,
        ready: false,
        model: 'fixture-vi',
        downloadState: 'downloading',
        downloadProgress: { completed: bytes, total: 1000, unit: 'bytes' },
      }),
    download: jest.fn(() => task),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  try {
    const runtime = createNativeTranslationRuntime(native);
    const waiting = runtime.download(true);
    let settled = false;
    void waiting.then(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(100_000);
    bytes = 100;
    await runtime.status();
    await jest.advanceTimersByTimeAsync(100_000);
    bytes = 200;
    await runtime.status();
    expect(settled).toBe(false);
    expect(runtime.operation()).toBe('downloading');
    finish();
    expect(await waiting).toEqual({ kind: 'right', value: undefined });
  } finally {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});

test('task-owned sampling keeps hidden transfers alive without a mounted screen and retains the original clock', async () => {
  jest.useFakeTimers();
  const began = Date.now();
  let finish!: () => void;
  const task = new Promise<void>(resolve => {
    finish = resolve;
  });
  const native: Spec = {
    status: async () =>
      JSON.stringify({
        supported: true,
        ready: false,
        model: 'fixture-vi',
        downloadProgress: {
          completed: Math.min(900, Math.floor((Date.now() - began) / 1000)),
          total: 1000,
          unit: 'bytes',
        },
      }),
    download: jest.fn(() => task),
    restartDownload: jest.fn(async () => {}),
    remove: jest.fn(async () => {}),
    translate: jest.fn(async () => 'fixture'),
    close: jest.fn(async () => {}),
  };
  try {
    const runtime = createNativeTranslationRuntime(native);
    const pending = runtime.download(true);
    await jest.advanceTimersByTimeAsync(210_000);
    // No external status polling or UI subscriber exists during those 210 seconds.
    expect(runtime.operation()).toBe('downloading');
    expect(await runtime.status()).toMatchObject({
      value: { downloadStartedAt: began },
    });
    expect(native.download).toHaveBeenCalledTimes(1);
    finish();
    expect(await pending).toMatchObject({ kind: 'right' });
  } finally {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
  }
});
