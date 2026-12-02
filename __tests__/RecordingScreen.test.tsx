import { Platform, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
const mockPermission = jest.fn<Promise<string>, []>();
const mockBegin = jest
  .fn<Promise<void>, [string]>()
  .mockResolvedValue(undefined);
const mockCancel = jest
  .fn<Promise<void>, [string]>()
  .mockResolvedValue(undefined);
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
  recordStart: (session: string) => mockBegin(session),
  recordState: async () =>
    JSON.stringify({ durationMs: 1400, finished: false }),
  recordFinish: async () => JSON.stringify(mockAsset),
  recordCancel: (session: string) => mockCancel(session),
  recordingMatches: async () => true,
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
  mockPermission.mockResolvedValue('granted').mockResolvedValueOnce('blocked');
  mockLoad.mockResolvedValue(JSON.stringify(mockPlayState));
  const root = await render(<App />);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Ghi âm');
  await enter(root, 'library.editor.input.source', 'Hello there.');
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.recording.open');
  expect(mockPermission).not.toHaveBeenCalled();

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
  await click(root, 'reader.recording.open');
  expect(findNative(root, 'recording.saved')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT audio_asset_id FROM recording_drafts',
      )
    ).rows,
  ).toEqual([{ audio_asset_id: mockAsset.fileId }]);
});
