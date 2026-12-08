import { AppState } from 'react-native';
import { createNativeTranslationRuntime } from '../native-translation';
import type { Spec } from '@/specs/NativeGStudyTranslation';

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
