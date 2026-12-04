import type {
  AudioResult,
  PlayerSnapshot,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioPlayer } from '@/domain/services/audio-ports';
import { playMaterial } from '@/domain/use-cases/audio/play-material';
import {
  planArticleSpeech,
  planArticleSpeechFrom,
} from '@/domain/use-cases/audio/chunk-text';

const sources: SampleAudioSource[] = ['first', 'second', 'third'].map(
  segmentId => ({
    materialId: 'lesson',
    contentVersion: 1,
    segmentId,
    text: segmentId,
  }),
);

function success<T>(value: T): AudioResult<T> {
  return { kind: 'right', value };
}

function asset(source: SampleAudioSource): SampleAudioAsset {
  return {
    fileId: source.segmentId,
    checksum: 'fixture',
    byteLength: 512,
    durationMs: 1000,
  };
}

function fixture() {
  const snapshot: PlayerSnapshot = {
    durationMs: 1000,
    positionMs: 0,
    playing: false,
    speed: 1,
    looping: false,
  };
  const load = jest.fn<
    ReturnType<SampleAudioPlayer['load']>,
    Parameters<SampleAudioPlayer['load']>
  >(async () => success(snapshot));
  const command = jest.fn<
    ReturnType<SampleAudioPlayer['command']>,
    Parameters<SampleAudioPlayer['command']>
  >(async (_session, action) =>
    success({
      ...snapshot,
      playing: action === 'play',
      positionMs: action === 'snapshot' ? snapshot.durationMs : 0,
    }),
  );
  const stop = jest.fn(async (_session: string) => {});
  const controller = new AbortController();
  return {
    controller,
    audio: {
      read: jest.fn(async (source: SampleAudioSource) =>
        success(source.segmentId === 'second' ? null : asset(source)),
      ),
      generate: jest.fn(
        async (
          source: SampleAudioSource,
          _signal: AbortSignal,
          _consent: boolean,
        ) => success(asset(source)),
      ),
    },
    player: { load, command, stop },
    sources,
    session: 'audio',
    signal: controller.signal,
    speed: 0.75,
    onProgress: jest.fn(),
    wait: async () => {},
  };
}

test('phát câu đã tải theo thứ tự, áp dụng tốc độ và bỏ qua câu thiếu', async () => {
  const options = fixture();
  const result = await playMaterial({ ...options, generateMissing: false });

  expect(result).toEqual(success({ played: 2, skipped: 1 }));
  expect(options.audio.generate).not.toHaveBeenCalled();
  expect(options.player.load.mock.calls).toEqual([
    ['audio', 'first'],
    ['audio', 'third'],
  ]);
  expect(options.player.command.mock.calls).toEqual([
    ['audio', 'speed', 0.75],
    ['audio', 'play'],
    ['audio', 'snapshot'],
    ['audio', 'speed', 0.75],
    ['audio', 'play'],
    ['audio', 'snapshot'],
  ]);
  expect(options.player.stop).toHaveBeenCalledWith('audio');
});

test('chỉ tạo câu còn thiếu khi được đồng ý, sau đó phát đủ cả bài', async () => {
  const options = fixture();
  expect(await playMaterial({ ...options, generateMissing: true })).toEqual(
    success({ played: 3, skipped: 0 }),
  );
  expect(options.audio.generate.mock.calls).toEqual([
    [sources[1], options.signal, true],
  ]);
  expect(options.player.load.mock.calls.map(([, fileId]) => fileId)).toEqual([
    'first',
    'second',
    'third',
  ]);
});

test('dừng giữa câu không phát hay gửi câu tiếp theo', async () => {
  const options = fixture();
  const result = await playMaterial({
    ...options,
    generateMissing: true,
    wait: async () => options.controller.abort(),
  });
  expect(result).toEqual({ kind: 'left', error: { code: 'cancelled' } });
  expect(options.audio.read.mock.calls).toEqual([[sources[0]]]);
  expect(options.audio.generate).not.toHaveBeenCalled();
  expect(options.player.stop).toHaveBeenCalledWith('audio');
});

test('tiếp tục phát các WAV đã tải khi ở nền và dừng ở câu chưa tải khi ở nền', async () => {
  const options = fixture();
  let background = false;
  options.onProgress.mockImplementation(update => {
    if (update.index === 0 && !update.preparing) background = true;
  });

  const cachedResult = await playMaterial({
    ...options,
    generateMissing: false,
    isBackground: () => background,
  });
  expect(cachedResult).toEqual(success({ played: 2, skipped: 1 }));
  expect(options.player.load.mock.calls).toEqual([
    ['audio', 'first'],
    ['audio', 'third'],
  ]);
  expect(options.player.stop).toHaveBeenCalledWith('audio');

  const gapOptions = fixture();
  background = false;
  gapOptions.onProgress.mockImplementation(update => {
    if (update.index === 0 && !update.preparing) background = true;
  });
  const gapResult = await playMaterial({
    ...gapOptions,
    generateMissing: true,
    isBackground: () => background,
  });
  expect(gapResult).toEqual({ kind: 'left', error: { code: 'missing' } });
  expect(gapOptions.audio.generate).not.toHaveBeenCalled();
  expect(gapOptions.player.load.mock.calls).toEqual([['audio', 'first']]);
});

test('không phát trạng thái preparing giữa các câu đã tải sẵn', async () => {
  const options = fixture();
  options.audio.read.mockImplementation(async source => success(asset(source)));
  const result = await playMaterial({ ...options, generateMissing: false });
  expect(result).toEqual(success({ played: 3, skipped: 0 }));
  const preparingIndexes = options.onProgress.mock.calls
    .map(([progress]) => progress)
    .filter(progress => progress.preparing)
    .map(progress => progress.index);
  expect(preparingIndexes).toEqual([0]);
});

test('nhảy tới câu chỉ phát khi có audio bắt đầu tại câu đó', async () => {
  const options = fixture();
  const result = await playMaterial({
    ...options,
    sources: sources.slice(1),
    generateMissing: false,
    requireFirstSource: true,
  });
  expect(result).toMatchObject({ kind: 'left', error: { code: 'missing' } });
  expect(options.player.load).not.toHaveBeenCalled();
  expect(options.audio.generate).not.toHaveBeenCalled();
});

test('khi chuyển mục, sự kiện phát nêu đúng câu nguồn và vị trí tua', async () => {
  const options = fixture();
  let pending = true;
  const result = await playMaterial({
    ...options,
    generateMissing: false,
    takeSeek: () => {
      if (!pending) return null;
      pending = false;
      return { index: 2, positionMs: 300 };
    },
  });
  expect(result).toEqual(success({ played: 1, skipped: 0 }));
  expect(options.player.load.mock.calls).toEqual([
    ['audio', 'first'],
    ['audio', 'third'],
  ]);
  expect(options.player.command).toHaveBeenCalledWith('audio', 'seek', 300);
  expect(options.onProgress).toHaveBeenCalledWith(
    expect.objectContaining({
      source: sources[2],
      preparing: false,
    }),
  );
});

test('Gemini chỉ tạo hậu tố đoạn đầu khi bắt đầu giữa đoạn và giữ nhóm cache phía sau', () => {
  const first = 'A'.repeat(180);
  const document = {
    id: 'lesson',
    contentVersion: 1,
    segments: [
      { id: 'a', text: first },
      { id: 'b', text: first },
      { id: 'c', text: first },
      { id: 'd', text: first },
    ],
  };
  const full = planArticleSpeech(document);
  const jumped = planArticleSpeechFrom(document, 'b');
  expect(jumped[0].source).toMatchObject({ segmentId: 'b', text: first });
  expect(jumped.slice(1)).toEqual(full.slice(1));
});

test('lặp cả bài đợi 5 giây trước khi phát lại từ đầu', async () => {
  jest.useFakeTimers();
  const options = fixture();
  let loopEnabled = true;
  let plays = 0;
  options.player.command.mockImplementation(async (_session, action) => {
    if (action === 'play') {
      plays++;
      if (plays >= 4) loopEnabled = false;
    }
    return success({
      durationMs: 1000,
      positionMs: action === 'snapshot' ? 1000 : 0,
      playing: action === 'play',
      speed: 1,
      looping: false,
    });
  });

  try {
    const result = playMaterial({
      ...options,
      generateMissing: false,
      loop: () => loopEnabled,
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(plays).toBe(2);
    await jest.advanceTimersByTimeAsync(4999);
    expect(plays).toBe(2);
    await jest.advanceTimersByTimeAsync(1);

    expect(await result).toEqual(success({ played: 4, skipped: 1 }));
    expect(options.player.load.mock.calls).toEqual([
      ['audio', 'first'],
      ['audio', 'third'],
      ['audio', 'first'],
      ['audio', 'third'],
    ]);
  } finally {
    jest.useRealTimers();
  }
});

test('dừng trong khoảng nghỉ hủy bộ hẹn giờ và không bắt đầu vòng mới', async () => {
  jest.useFakeTimers();
  const options = fixture();
  try {
    const result = playMaterial({
      ...options,
      generateMissing: false,
      loop: true,
    });
    await jest.advanceTimersByTimeAsync(0);
    expect(options.player.load).toHaveBeenCalledTimes(2);
    options.controller.abort();
    expect(await result).toMatchObject({
      kind: 'left',
      error: { code: 'cancelled' },
    });
    expect(jest.getTimerCount()).toBe(0);
    expect(options.player.load).toHaveBeenCalledTimes(2);
    expect(options.player.stop).toHaveBeenCalledWith('audio');
  } finally {
    jest.useRealTimers();
  }
});

test('loop bật nhưng cả bài chưa có audio thì thoát an toàn không lặp vô hạn', async () => {
  const options = fixture();
  options.audio.read.mockResolvedValue(success(null));

  const result = await playMaterial({
    ...options,
    generateMissing: false,
    loop: true,
  });

  expect(result).toEqual(success({ played: 0, skipped: 3 }));
  expect(options.player.load).not.toHaveBeenCalled();
});
