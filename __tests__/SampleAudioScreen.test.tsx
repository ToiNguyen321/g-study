/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import type { PlayerSnapshot } from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';
import { wavFixture, wavWithPauses } from '../test-utils/wav-fixture';

const mockConnection = openTestDatabase();
const mockRequest = jest.fn();
const mockStop = jest.fn(async (_session: string) => {});
let mockNextFile = 7;
let mockPlayer: PlayerSnapshot;
let mockDurationMs = 1000;

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => 'fixture-key-id',
  request: (...args: unknown[]) => mockRequest(...args),
  cancel: jest.fn(),
  digest: async (text: string) =>
    mockCreateHash('sha256').update(text).digest('hex'),
}));
jest.mock('@/specs/NativeGStudyMedia', () => ({
  put: async (base64: string) =>
    JSON.stringify({
      fileId: `00000000-0000-4000-8000-${String(mockNextFile++).padStart(
        12,
        '0',
      )}`,
      checksum: mockCreateHash('sha256')
        .update(Buffer.from(base64, 'base64'))
        .digest('hex'),
    }),
  matches: async () => true,
  remove: async () => {},
  stop: (session: string) => mockStop(session),
  load: async () => {
    mockPlayer = {
      durationMs: mockDurationMs,
      positionMs: 0,
      playing: false,
      speed: 1,
      looping: false,
    };
    return JSON.stringify(mockPlayer);
  },
  control: async (session: string, action: string, value: number) => {
    if (action === 'play') mockPlayer.playing = true;
    if (action === 'pause') mockPlayer.playing = false;
    if (action === 'seek')
      mockPlayer.positionMs = Math.min(value, mockPlayer.durationMs);
    if (action === 'speed') mockPlayer.speed = value;
    if (action === 'loop') mockPlayer.looping = value === 1;
    if (action === 'snapshot' && session.startsWith('material-audio-')) {
      mockPlayer.playing = false;
      mockPlayer.positionMs = mockPlayer.durationMs;
    }
    return JSON.stringify(mockPlayer);
  },
}));

afterAll(() => mockConnection.close());
afterEach(() => {
  mockDurationMs = 1000;
});

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

async function enter(root: ReactTestInstance, id: string, value: string) {
  const field = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!field) throw new Error(`Expected field ${id}.`);
  await act(async () => field.props.onChangeText(value));
}

function speechWire(bytes = wavFixture()) {
  return JSON.stringify({
    status: 200,
    body: JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: {
            parts: [
              {
                inlineData: {
                  mimeType: 'audio/wav',
                  data: Buffer.from(bytes).toString('base64'),
                },
              },
            ],
          },
        },
      ],
    }),
  });
}

test('Reader chỉ tạo audio khi yêu cầu, phát cache và dừng khi đổi câu', async () => {
  mockRequest.mockResolvedValue(speechWire());
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Nghe câu');
  await enter(root, 'library.editor.input.source', 'Good morning. Come in.');
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.gemini');
  await click(root, 'reader.audio.sentence.open');
  expect(mockRequest).not.toHaveBeenCalled();
  await click(root, 'sampleAudio.generate');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'sampleAudio.elapsed')[0].props.children).toBe(
    '0:00',
  );
  expect(findNative(root, 'sampleAudio.duration')[0].props.children).toBe(
    '0:01',
  );

  mockDurationMs = 20_000;
  await click(root, 'sampleAudio.playPause');
  expect(mockPlayer.playing).toBe(true);
  const [timeline] = findNative(root, 'sampleAudio.timeline');
  const adjust = (actionName: 'increment' | 'decrement') =>
    timeline.props.onAccessibilityAction({ nativeEvent: { actionName } });
  await act(async () => {
    adjust('increment');
    adjust('increment');
    adjust('increment');
    adjust('increment');
  });
  expect(mockPlayer.positionMs).toBe(20_000);
  await act(async () => {
    adjust('decrement');
    adjust('decrement');
    adjust('decrement');
  });
  expect(mockPlayer.positionMs).toBe(5000);
  expect(findNative(root, 'sampleAudio.elapsed')[0].props.children).toBe(
    '0:05',
  );
  await act(async () => {
    adjust('decrement');
    adjust('decrement');
  });
  expect(mockPlayer.positionMs).toBe(0);
  await click(root, 'sampleAudio.speed');
  await click(root, 'playbackSpeed.decrease');
  expect(mockPlayer.speed).toBe(0.95);
  await click(root, 'playbackSpeed.preset.0.75');
  expect(mockPlayer.speed).toBe(0.75);
  await click(root, 'playbackSpeed.increase');
  expect(mockPlayer.speed).toBe(0.8);
  await click(root, 'playbackSpeed.preset.1.5');
  expect(mockPlayer.speed).toBe(1.5);
  await click(root, 'playbackSpeed.preset.1');
  expect(mockPlayer.speed).toBe(1);
  await click(root, 'app.popup.dismiss');
  await click(root, 'sampleAudio.loop');
  expect(mockPlayer.looping).toBe(true);
  await click(root, 'sampleAudio.playPause');
  expect(mockPlayer.playing).toBe(false);

  await click(root, 'reader.next');
  expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
  expect(mockStop).toHaveBeenCalledTimes(1);
  await click(root, 'reader.previous');
  expect(findNative(root, 'sampleAudio.playPause')).toHaveLength(1);
  await click(root, 'reader.practice.open');
  await click(root, 'reader.practice.listening');
  const listening = findNative(root, 'listening.screen.root')[0];
  await click(listening, 'sampleAudio.playPause');
  expect(mockPlayer.playing).toBe(true);
  await click(listening, 'listening.next');
  expect(findNative(listening, 'sampleAudio.generate')).toHaveLength(1);
  expect(mockStop).toHaveBeenCalledTimes(3);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await click(listening, 'listening.previous');
  await click(listening, 'sampleAudio.voice.options');
  expect(findNative(listening, 'sampleAudio.voice.Aoede')).toHaveLength(1);
  await click(listening, 'sampleAudio.voice.Puck');
  expect(findNative(listening, 'sampleAudio.generate')).toHaveLength(1);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT preferred_voice FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ preferred_voice: 'Puck' }]);
  await click(listening, 'sampleAudio.generate');
  expect(mockRequest).toHaveBeenCalledTimes(2);
  expect(
    JSON.parse(mockRequest.mock.calls[1][2]).generationConfig.speechConfig
      .voiceConfig.prebuiltVoiceConfig.voiceName,
  ).toBe('Puck');
  await click(listening, 'sampleAudio.voice.Kore');
  expect(findNative(listening, 'sampleAudio.playPause')).toHaveLength(1);
  expect(mockRequest).toHaveBeenCalledTimes(2);
  await click(listening, 'sampleAudio.voice.preview.Aoede');
  expect(mockRequest).toHaveBeenCalledTimes(3);
  expect(JSON.parse(mockRequest.mock.calls[2][2])).toMatchObject({
    contents: [
      {
        parts: [{ text: 'A little practice goes a long way.' }],
      },
    ],
    generationConfig: {
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
      },
    },
  });
  expect(mockPlayer.playing).toBe(true);
  await click(listening, 'sampleAudio.voice.preview.Aoede');
  await click(listening, 'sampleAudio.voice.preview.Aoede');
  expect(mockRequest).toHaveBeenCalledTimes(3);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT preferred_voice FROM language_profiles',
      )
    ).rows,
  ).toEqual([{ preferred_voice: 'Kore' }]);
});

test('Gemini gộp câu khi nghe cả bài và tiếp tục đúng đoạn sau HTTP 429', async () => {
  mockRequest
    .mockReset()
    .mockResolvedValueOnce(speechWire())
    .mockResolvedValueOnce(JSON.stringify({ status: 429, body: '{}' }))
    .mockResolvedValue(speechWire());
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(
    root,
    'library.editor.input.title',
    'Nghe cả bài khi chạm hạn mức',
  );
  const body =
    ' practice the example slowly and keep the last sound clear'.repeat(3);
  const sentences = ['First', 'Second', 'Third', 'Fourth'].map(
    name => name + body + '.',
  );
  await enter(root, 'library.editor.input.source', sentences.join(' '));
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.gemini');
  await click(root, 'reader.audio.material.open');

  await click(root, 'reader.audio.material.generate');
  const generate = () => findNative(root, 'reader.audio.material.generate')[0];
  for (let attempt = 0; !generate() && attempt < 15; attempt++) {
    await act(async () => new Promise(resolve => setTimeout(resolve, 100)));
  }
  expect(generate().props.accessibilityLabel).toBe(
    translate('reader.audio.material.quotaResume'),
  );
  const texts = () =>
    mockRequest.mock.calls.map(
      call => JSON.parse(call[2]).contents[0].parts[0].text,
    );
  const second = sentences.slice(2).join('\n');
  expect(texts()).toEqual([sentences.slice(0, 2).join('\n'), second]);

  await click(root, 'reader.audio.material.generate');
  expect(texts()).toEqual([sentences.slice(0, 2).join('\n'), second, second]);
});

test('bản thử gửi cả bài trong một request và phát các WAV cắt theo câu', async () => {
  mockRequest.mockReset().mockResolvedValue(speechWire(wavWithPauses(2)));
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Bài mẫu thử cắt WAV');
  await enter(
    root,
    'library.editor.input.source',
    'Read slowly. Take a breath.',
  );
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.gemini');
  await click(root, 'reader.audio.material.open');
  await click(root, 'reader.audio.material.trial');

  const complete = () => findNative(root, 'reader.audio.material.complete');
  for (let attempt = 0; complete().length === 0 && attempt < 20; attempt++) {
    await act(async () => new Promise(resolve => setTimeout(resolve, 100)));
  }
  expect(complete()).toHaveLength(1);
  expect(complete()[0].props.children).toContain('2');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(
    JSON.parse(mockRequest.mock.calls[0][2]).contents[0].parts[0].text,
  ).toBe('Read slowly.\n<long pause>\nTake a breath.');
  expect(
    (
      await mockConnection.database.execute(
        "SELECT ref FROM offline_tts_clip_bindings WHERE kind = 'sentence'",
      )
    ).rows,
  ).toHaveLength(2);
  await click(root, 'reader.audio.material.trial');
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('Reader offline preference reuses a cached Gemini sentence without another request', async () => {
  mockRequest.mockReset().mockResolvedValue(speechWire());
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(
    findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    )!,
  );
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Cached Gemini fallback');
  await enter(
    root,
    'library.editor.input.source',
    'A saved sentence stays available.',
  );
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.audio.open');
  expect(
    findNative(root, 'reader.audio.provider.kitten')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await click(root, 'reader.audio.provider.gemini');
  await click(root, 'reader.audio.sentence.open');
  await click(root, 'sampleAudio.generate');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.kitten');
  await click(root, 'reader.audio.sentence.open');
  expect(findNative(root, 'sampleAudio.generate')).toHaveLength(0);
  await click(root, 'sampleAudio.playPause');
  expect(mockPlayer.playing).toBe(true);
  expect(mockRequest).toHaveBeenCalledTimes(1);
});
