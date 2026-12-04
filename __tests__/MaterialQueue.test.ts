import type {
  AudioResult,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type {
  MaterialQueueCapabilities,
  MaterialQueueCommand,
  MaterialQueueItemInput,
  MaterialQueuePlayer,
  MaterialQueueSnapshot,
  MaterialQueueStartInput,
} from '@/domain/services/audio-ports';
import {
  formatQueueItemLabel,
  playMaterialQueue,
} from '@/domain/use-cases/audio/play-material-queue';
import type { MaterialQueueSessionHandle } from '@/domain/use-cases/audio/play-material-queue';
import { createNativeMaterialQueue } from '@/infrastructure/media/native-sample-audio';

const sources: SampleAudioSource[] = ['first', 'second', 'third'].map(
  segmentId => ({
    materialId: 'lesson',
    contentVersion: 1,
    segmentId,
    text: `Secret sentence text ${segmentId}`,
  }),
);

const labels = sources.map((_, index) =>
  formatQueueItemLabel('Câu', index + 1, index + 1, sources.length),
);

function success<T>(value: T): AudioResult<T> {
  return { kind: 'right', value };
}

function asset(source: SampleAudioSource): SampleAudioAsset {
  return {
    fileId: `00000000-0000-4000-8000-${source.segmentId
      .padEnd(12, '0')
      .slice(0, 12)}`,
    checksum: 'fixture',
    byteLength: 512,
    durationMs: 1000,
  };
}

function createMockQueue(
  onSnapshot: () => MaterialQueueSnapshot,
  onAppend?: (items: MaterialQueueItemInput[]) => MaterialQueueSnapshot,
) {
  return {
    capabilities: jest.fn<Promise<MaterialQueueCapabilities>, []>(async () => ({
      backgroundQueue: true,
      nowPlaying: true,
    })),
    start: jest.fn<
      Promise<AudioResult<MaterialQueueSnapshot>>,
      [string, MaterialQueueStartInput]
    >(async () => success(onSnapshot())),
    control: jest.fn<
      Promise<AudioResult<MaterialQueueSnapshot>>,
      [string, MaterialQueueCommand, number?]
    >(async () => success(onSnapshot())),
    append: jest.fn<
      Promise<AudioResult<MaterialQueueSnapshot>>,
      [string, MaterialQueueItemInput[]]
    >(async (_session, items) =>
      success(onAppend ? onAppend(items) : onSnapshot()),
    ),
    stop: jest.fn<Promise<void>, [string]>(async () => {}),
  } satisfies MaterialQueuePlayer;
}

test('createNativeMaterialQueue falls back safely when native lacks queue methods', async () => {
  const queue = createNativeMaterialQueue(null);
  expect(await queue.capabilities()).toEqual({
    backgroundQueue: false,
    nowPlaying: false,
  });
  expect(
    await queue.start('s1', {
      items: [],
      completeArticle: false,
      speed: 1,
      repeatAll: false,
      startIndex: 0,
    }),
  ).toMatchObject({ kind: 'left', error: { code: 'unavailable' } });
});

test('playMaterialQueue advances natively in background without 300ms JS polling and reconciles on foreground', async () => {
  let background = false;
  let handle: MaterialQueueSessionHandle | undefined;
  let currentSnap: MaterialQueueSnapshot = {
    state: 'playing',
    itemIndex: 1,
    itemPositionMs: 200,
    timelinePositionMs: 1200,
    totalDurationMs: 3000,
    speed: 1,
    repeatAll: true,
    sequence: 1,
  };

  let onWaitCalled!: () => void;
  const waited = new Promise<void>(resolve => {
    onWaitCalled = resolve;
  });

  const queue = createMockQueue(() => currentSnap);
  const controller = new AbortController();
  const generationController = new AbortController();
  const onProgress = jest.fn();
  const onSnapshot = jest.fn();
  let waitCount = 0;

  const run = playMaterialQueue({
    audio: {
      read: async source => success(asset(source)),
      generate: jest.fn(async source => success(asset(source))),
    },
    queue,
    sources,
    labels,
    session: 'material-audio-background-1',
    signal: controller.signal,
    generationSignal: generationController.signal,
    startPlanIndex: 1,
    generateMissing: false,
    speed: 1.05,
    loop: true,
    stopAtGap: true,
    requireFirstSource: true,
    isBackground: () => background,
    onProgress,
    onSnapshot,
    onReadyHandle: h => {
      handle = h;
    },
    wait: async () => {
      waitCount++;
      if (waitCount === 1) {
        background = true;
        onWaitCalled();
      }
    },
  });

  await waited;
  // Wait long enough to confirm no background polling calls happen.
  await new Promise(resolve => setTimeout(resolve, 40));
  expect(queue.start).toHaveBeenCalledWith(
    'material-audio-background-1',
    expect.objectContaining({
      completeArticle: true,
      repeatAll: true,
      startIndex: 1,
      speed: 1.05,
      items: [
        expect.objectContaining({ label: 'Câu 1/3' }),
        expect.objectContaining({ label: 'Câu 2/3' }),
        expect.objectContaining({ label: 'Câu 3/3' }),
      ],
    }),
  );
  // Safe positional labels never leak raw lesson text.
  const passedItems = queue.start.mock.calls[0][1].items;
  expect(
    passedItems.every(item => !item.label.includes('Secret sentence')),
  ).toBe(true);
  expect(queue.control).not.toHaveBeenCalled();

  // Simulate advancing to item 3 and changing speed via lock screen while backgrounded, then returning to foreground.
  currentSnap = {
    state: 'completed',
    itemIndex: 2,
    itemPositionMs: 1000,
    timelinePositionMs: 3000,
    totalDurationMs: 3000,
    speed: 1.15,
    repeatAll: true,
    sequence: 4,
  };
  background = false;
  handle?.notifyForeground();

  expect(await run).toEqual(success({ played: 3, skipped: 0 }));
  expect(queue.control).toHaveBeenCalledTimes(1);
  expect(onSnapshot).toHaveBeenLastCalledWith(
    expect.objectContaining({ itemIndex: 2, speed: 1.15, state: 'completed' }),
  );
  expect(queue.stop).toHaveBeenCalledWith('material-audio-background-1');
});

test('playMaterialQueue stops at cache gap without generating in background and disables repeat on partial prefix', async () => {
  const background = true;
  const currentSnap: MaterialQueueSnapshot = {
    state: 'completed',
    itemIndex: 0,
    itemPositionMs: 1000,
    timelinePositionMs: 1000,
    totalDurationMs: 1000,
    speed: 1,
    repeatAll: false,
    sequence: 1,
  };
  const generate = jest.fn(async (source: SampleAudioSource) =>
    success(asset(source)),
  );
  const queue = createMockQueue(() => currentSnap);

  const result = await playMaterialQueue({
    audio: {
      read: async source =>
        success(source.segmentId === 'first' ? asset(source) : null),
      generate,
    },
    queue,
    sources,
    labels,
    session: 'material-audio-background-2',
    signal: new AbortController().signal,
    generationSignal: new AbortController().signal,
    startPlanIndex: 0,
    generateMissing: true,
    speed: 1,
    loop: true,
    stopAtGap: false,
    requireFirstSource: false,
    isBackground: () => background,
    onProgress: jest.fn(),
    wait: async () => {},
  });

  expect(queue.start).toHaveBeenCalledWith(
    'material-audio-background-2',
    expect.objectContaining({
      completeArticle: false,
      repeatAll: false,
    }),
  );
  expect(generate).not.toHaveBeenCalled();
  expect(result).toEqual({ kind: 'left', error: { code: 'missing' } });
});

test('playMaterialQueue appends generated items in foreground and drops stale results when backgrounded', async () => {
  let background = false;
  let seq = 1;
  let snap: MaterialQueueSnapshot = {
    state: 'playing',
    itemIndex: 0,
    itemPositionMs: 100,
    timelinePositionMs: 100,
    totalDurationMs: 1000,
    speed: 1,
    repeatAll: false,
    sequence: seq,
  };
  const queue = createMockQueue(
    () => {
      snap = { ...snap, state: 'completed', sequence: ++seq };
      return snap;
    },
    items => {
      snap = {
        ...snap,
        totalDurationMs: snap.totalDurationMs + items[0].durationMs,
        sequence: ++seq,
      };
      return snap;
    },
  );
  queue.start.mockImplementation(async () => success(snap));

  const genController = new AbortController();
  const generate = jest.fn(async (source: SampleAudioSource) => {
    if (source.segmentId === 'third') {
      // Simulate user backgrounding while generating the third item: stale result must not append.
      background = true;
      genController.abort();
    }
    return success(asset(source));
  });

  const result = await playMaterialQueue({
    audio: {
      read: async source =>
        success(source.segmentId === 'first' ? asset(source) : null),
      generate,
    },
    queue,
    sources,
    labels,
    session: 'material-audio-background-3',
    signal: new AbortController().signal,
    generationSignal: genController.signal,
    startPlanIndex: 0,
    generateMissing: true,
    speed: 1,
    loop: false,
    stopAtGap: false,
    requireFirstSource: false,
    isBackground: () => background,
    onProgress: jest.fn(),
    wait: async () => {},
  });

  expect(queue.append).toHaveBeenCalledTimes(1);
  expect(generate).toHaveBeenCalledTimes(2);
  expect(result).toEqual({ kind: 'left', error: { code: 'missing' } });
});
