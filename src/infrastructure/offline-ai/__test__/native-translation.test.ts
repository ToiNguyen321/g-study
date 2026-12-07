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
