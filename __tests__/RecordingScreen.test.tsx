import { encodeAudioBase64 } from '@/infrastructure/media/base64';
import { Platform, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
  skipOnboarding,
} from '../test-utils/render';

const mockConnection = openTestDatabase();
const mockPermission = jest.fn<Promise<string>, []>();
const mockBegin = jest
  .fn<Promise<void>, [string]>()
  .mockResolvedValue(undefined);
const mockCancel = jest
  .fn<Promise<void>, [string]>()
  .mockResolvedValue(undefined);
const mockReadRecording = jest.fn(async () =>
  encodeAudioBase64(new Uint8Array(5120)),
);
const mockGeminiRequest = jest.fn<Promise<string>, []>();
jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => 'speaking-config',
  digest: async () => 'b'.repeat(64),
  request: () => mockGeminiRequest(),
  cancel: jest.fn(),
}));
const mockLoad = jest.fn<Promise<string>, [string, string]>();
const mockPlayState = {
  durationMs: 1400,
  positionMs: 0,
  playing: false,
  speed: 1,
  looping: false,
};
const mockAsset = {
  fileId: '00000000-0000-4000-8000-000000000009',
  byteLength: 5120,
  durationMs: 1400,
  checksum: 'a'.repeat(64),
};

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyMedia', () => ({
  requestMicrophone: () => mockPermission(),
  matches: async () => true,
  load: async () => JSON.stringify(mockPlayState),
  recordStart: (session: string) => mockBegin(session),
  recordState: async () =>
    JSON.stringify({ durationMs: 1400, finished: false }),
  recordFinish: async () => JSON.stringify(mockAsset),
  recordCancel: (session: string) => mockCancel(session),
  recordingMatches: async () => true,
  readRecording: () => mockReadRecording(),
  removeRecording: jest.fn(),
  loadRecording: (session: string, fileId: string) => mockLoad(session, fileId),
  control: async (_session: string, command: string) =>
    JSON.stringify({ ...mockPlayState, playing: command === 'play' }),
  stop: jest.fn().mockResolvedValue(undefined),
}));

afterAll(() => mockConnection.close());

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

async function enter(root: ReactTestInstance, id: string, value: string) {
  const field = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!field) throw new Error(`Expected input ${id}.`);
  await act(async () => field.props.onChangeText(value));
}

test('chỉ hỏi quyền khi bấm ghi, lưu và phát lại, hủy lượt mới giữ bản đã lưu', async () => {
  expect(Platform.OS).toBe('ios');
  mockGeminiRequest.mockResolvedValue(
    JSON.stringify({
      status: 200,
      body: JSON.stringify({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    summary: 'Nói rõ ràng.',
                    score: null,
                    metrics: {},
                    errors: [],
                    suggestions: [],
                    transcript: 'Hello there.',
                  }),
                },
              ],
            },
          },
        ],
      }),
    }),
  );
  mockPermission.mockResolvedValue('granted').mockResolvedValueOnce('blocked');
  mockLoad.mockResolvedValue(JSON.stringify(mockPlayState));
  const root = await render(<App />);
  await skipOnboarding(root);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Ghi âm');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await act(async () => {
    await mockConnection.database.execute(
      `INSERT INTO audio_assets
      (id, owner_id, material_id, segment_id, content_version, kind, mime_type, relative_path,
       byte_length, duration_ms, status, text_hash, cache_key, locale, voice, model, checksum, created_at, updated_at)
      SELECT '00000000-0000-4000-8000-000000000001', owner_id, material_id, id, content_version,
        'reference', 'audio/wav', 'reference-audio/00000000-0000-4000-8000-000000000001.wav',
        48044, 1000, 'ready', ?, ?, 'en-US', 'Kore', 'gemini-3.8-flash-lite-tts', ?, ?, ? FROM segments`,
      [
        'b'.repeat(64),
        'b'.repeat(64),
        'c'.repeat(64),
        '2026-12-02T10:00:00Z',
        '2026-12-02T10:00:00Z',
      ],
    );
  });
  await click(root, 'reader.practice.open');
  await click(root, 'reader.recording.open');
  expect(mockPermission).not.toHaveBeenCalled();
  expect(
    findNative(root, 'speaking.mode.shadowing')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  // Listen-repeat shows the real sample player; read-aloud remains fully local.
  await click(root, 'speaking.mode.listenRepeat');
  expect(findNative(root, 'sampleAudio.root')).toHaveLength(1);
  await click(root, 'sampleAudio.playPause');
  expect(
    findNative(root, 'recording.start')[0].props.accessibilityState.disabled,
  ).toBe(true);
  expect(mockPermission).not.toHaveBeenCalled();
  await click(root, 'sampleAudio.playPause');
  expect(
    findNative(root, 'recording.start')[0].props.accessibilityState.disabled,
  ).toBe(false);
  await click(root, 'speaking.mode.readAloud');

  await click(root, 'recording.start');
  expect(findNative(root, 'recording.settings')).toHaveLength(1);
  expect(mockBegin).not.toHaveBeenCalled();
  await click(root, 'recording.start');
  expect(mockBegin).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'recording.elapsed')).toHaveLength(1);
  await click(root, 'recording.finish');
  expect(findNative(root, 'recording.saved')).toHaveLength(1);
  await click(root, 'recording.play');
  expect(mockLoad).toHaveBeenCalledWith(expect.any(String), mockAsset.fileId);
  await click(root, 'recording.start');
  await click(root, 'recording.cancel');
  expect(mockCancel).toHaveBeenCalledWith(mockBegin.mock.calls[1][0]);
  expect(findNative(root, 'recording.saved')).toHaveLength(1);
  await click(root, 'recording.header.back');
  await click(root, 'reader.practice.open');
  await click(root, 'reader.recording.open');
  expect(findNative(root, 'recording.saved')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT audio_asset_id FROM recording_drafts',
      )
    ).rows,
  ).toEqual([{ audio_asset_id: mockAsset.fileId }]);
  await click(root, 'speaking.submit');
  expect(findNative(root, 'speaking.result.root')).toHaveLength(1);
  expect(mockReadRecording).not.toHaveBeenCalled();
  await click(root, 'speaking.grade');
  expect(findNative(root, 'speaking.consent')).toHaveLength(1);
  await click(root, 'speaking.consent.local');
  expect(mockReadRecording).not.toHaveBeenCalled();
  expect(mockGeminiRequest).not.toHaveBeenCalled();
  mockLoad.mockRejectedValueOnce({ code: 'missing' });
  await click(root, 'speaking.result.play');
  expect(findNative(root, 'speaking.grade')[0].props.accessibilityLabel).toBe(
    translate('speaking.requestGrade'),
  );
  await click(root, 'speaking.result.play');
  expect(findNative(root, 'speaking.grade')[0].props.accessibilityLabel).toBe(
    translate('speaking.requestGrade'),
  );
  await click(root, 'speaking.result.play');
  expect(mockLoad).toHaveBeenCalledWith(expect.any(String), mockAsset.fileId);
  mockGeminiRequest.mockRejectedValueOnce({ code: 'offline' });
  await click(root, 'speaking.grade');
  await click(root, 'speaking.consent.send');
  expect(findNative(root, 'speaking.grade')[0].props.accessibilityLabel).toBe(
    translate('translation.retryGrade'),
  );
  expect(findNative(root, 'speaking.grade')[0].props.accessibilityLabel).toBe(
    translate('translation.retryGrade'),
  );
  expect(findNative(root, 'speaking.result.root')).toHaveLength(1);
  expect(findNative(root, 'speaking.assessment')).toHaveLength(0);
  await click(root, 'speaking.grade');
  await click(root, 'speaking.consent.send');
  expect(findNative(root, 'speaking.assessment')).toHaveLength(1);
  expect(findNative(root, 'speaking.score')).toHaveLength(0);
  const submitted = (
    await mockConnection.database.execute(
      "SELECT id FROM practice_attempts WHERE type = 'speaking'",
    )
  ).rows;
  expect(submitted).toHaveLength(1);
  const firstFile = mockAsset.fileId;
  mockAsset.fileId = '00000000-0000-4000-8000-000000000010';
  await click(root, 'speaking.repeat');
  expect(findNative(root, 'recording.saved')).toHaveLength(0);
  await click(root, 'recording.start');
  await click(root, 'recording.finish');
  await click(root, 'speaking.submit');
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id FROM practice_attempts WHERE type = 'speaking'",
      )
    ).rows,
  ).toHaveLength(2);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT id FROM audio_assets WHERE id = ?',
        [firstFile],
      )
    ).rows,
  ).toHaveLength(1);
});
