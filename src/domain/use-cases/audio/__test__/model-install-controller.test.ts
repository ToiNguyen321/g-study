import { createModelInstallController } from '../model-install-controller';
import type { AudioResult } from '@/domain/entities/audio/sample-audio';

test('onboarding and Settings join the same transfer, share progress and can cancel it after the first view leaves', async () => {
  let finish!: (result: AudioResult<void>) => void;
  let signal!: AbortSignal;
  let report!: (value: { bytesWritten: number }) => void;
  const perform = jest.fn(
    (_: string, __: boolean, progress: typeof report, active?: AbortSignal) => {
      signal = active!;
      report = progress;
      return new Promise<AudioResult<void>>(resolve => {
        finish = resolve;
      });
    },
  );
  const downloads = createModelInstallController(perform);
  const first = downloads.install('NanoInt8', false, jest.fn());
  await Promise.resolve();
  report({ bytesWritten: 12 });
  const settingsProgress = jest.fn();
  const joined = downloads.install('NanoInt8', false, settingsProgress);
  expect(perform).toHaveBeenCalledTimes(1);
  expect(settingsProgress).toHaveBeenCalledWith({ bytesWritten: 12 });
  expect(downloads.getSnapshot()).toMatchObject({
    model: 'NanoInt8',
    progress: { bytesWritten: 12 },
  });
  downloads.cancel();
  expect(signal.aborted).toBe(true);
  expect(downloads.getSnapshot()).toMatchObject({
    model: 'NanoInt8',
    cancelling: true,
  });
  report({ bytesWritten: 90 });
  expect(settingsProgress).toHaveBeenCalledTimes(1);
  finish({ kind: 'left', error: { code: 'offlineDownloadCancelled' } });
  await Promise.all([first, joined]);
  expect(downloads.getSnapshot()).toMatchObject({
    model: null,
    cancelling: false,
    error: { code: 'offlineDownloadCancelled' },
  });
});

test('a different active model reports download contention and a settled failure permits retry', async () => {
  let finish!: (result: AudioResult<void>) => void;
  const perform = jest.fn(
    () =>
      new Promise<AudioResult<void>>(resolve => {
        finish = resolve;
      }),
  );
  const downloads = createModelInstallController(perform);
  const pending = downloads.install('NanoInt8', false, jest.fn());
  await Promise.resolve();
  expect(await downloads.install('Mini', false, jest.fn())).toEqual({
    kind: 'left',
    error: { code: 'offlineDownloadBusy' },
  });
  finish({ kind: 'left', error: { code: 'offlineDownloadTimeout' } });
  await pending;
  perform.mockResolvedValueOnce({ kind: 'right', value: undefined });
  expect(await downloads.install('Mini', false, jest.fn())).toEqual({
    kind: 'right',
    value: undefined,
  });
  expect(downloads.getSnapshot().error).toBeNull();
});
