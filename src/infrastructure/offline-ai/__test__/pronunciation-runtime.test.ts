import {
  AcousticDriverFailure,
  createPronunciationRuntime,
} from '../pronunciation-runtime';
import type { AcousticDriver } from '../pronunciation-runtime';
import type { PronunciationRequest } from '@/domain/services/pronunciation';

jest.mock('../inference', () => {
  const { createExclusiveOfflineJob: create } =
    jest.requireActual<typeof import('../exclusive-job')>('../exclusive-job');
  return { offlineInference: { run: create(() => true).run } };
});

const request: PronunciationRequest = {
  ownerId: 'owner',
  languageProfileId: 'profile',
  jobId: 'job',
  attempt: {
    id: 'attempt',
    materialId: 'material',
    segmentId: 'segment',
    contentVersion: 1,
    locale: 'en-US',
    mode: 'readAloud',
    referenceText: 'Hello.',
    createdAt: '2026-12-07T00:00:00Z',
    asset: {
      fileId: 'file',
      checksum: 'a'.repeat(64),
      byteLength: 4,
      durationMs: 1400,
    },
  },
};

test('prepared source does not activate scoring without quality approval', async () => {
  const driver: AcousticDriver = {
    status: jest.fn(),
    score: jest.fn(),
    close: jest.fn(),
  };
  const runtime = createPronunciationRuntime(driver);
  expect(runtime.available).toBe(false);
  expect(await runtime.assess(request, new AbortController().signal)).toEqual({
    kind: 'left',
    error: { code: 'unsupported' },
  });
  expect(driver.score).not.toHaveBeenCalled();
});

test('cancel keeps the inference lease until native scoring and close have settled', async () => {
  let finish!: (value: Awaited<ReturnType<AcousticDriver['score']>>) => void;
  let started!: () => void;
  const began = new Promise<void>(resolve => {
    started = resolve;
  });
  const driver: AcousticDriver = {
    status: jest.fn(),
    score: jest.fn(
      () =>
        new Promise(resolve => {
          finish = resolve;
          started();
        }),
    ),
    close: jest.fn(async () => {}),
  };
  const runtime = createPronunciationRuntime(driver, true);
  const controller = new AbortController();
  const first = runtime.assess(request, controller.signal);
  await began;
  controller.abort();
  expect(await runtime.assess(request, new AbortController().signal)).toEqual({
    kind: 'left',
    error: { code: 'busy' },
  });
  expect(driver.close).not.toHaveBeenCalled();
  finish({
    json: '{}',
    target: {},
    durationMs: 1400,
    engineVersion: 'engine',
    artifactVersion: 'artifact',
    scoringVersion: 'scoring',
  });
  expect(await first).toEqual({ kind: 'left', error: { code: 'cancelled' } });
  expect(driver.close).toHaveBeenCalledTimes(1);
});

test.each(['engineError', 'insufficientAudio'] as const)(
  'preserves %s rather than conflating decoding failures with speech quality',
  async code => {
    const driver: AcousticDriver = {
      status: jest.fn(),
      score: jest.fn(async () => {
        throw new AcousticDriverFailure(code);
      }),
      close: jest.fn(async () => {}),
    };
    const runtime = createPronunciationRuntime(driver, true);
    await expect(
      runtime.assess(request, new AbortController().signal),
    ).resolves.toEqual({ kind: 'left', error: { code } });
    expect(driver.close).toHaveBeenCalledTimes(1);
  },
);
