import type {
  AudioResult,
  PlayerSnapshot,
  SampleAudioAsset,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import type { SampleAudioPlayer } from '@/domain/services/audio-ports';
import { playMaterial } from '@/domain/use-cases/audio/play-material';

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
