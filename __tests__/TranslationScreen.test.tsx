/// <reference types="node" />

import { Alert, Modal, TextInput } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { act } from 'react-test-renderer';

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
const mockRequest = jest.fn<
  Promise<string>,
  [string, string, string, string, string]
>();
const mockLocalTranslate = jest.fn<Promise<string>, [string, string, string]>();
let replacementAlert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>;

jest.mock('@/specs/NativeGStudyTranslation', () => ({
  status: async () =>
    JSON.stringify({
      supported: true,
      ready: true,
      model: 'fixture-sdk:vi:revision-unknown',
    }),
  translate: (text: string, source: string, target: string) =>
    mockLocalTranslate(text, source, target),
  download: jest.fn(),
  remove: jest.fn(),
  close: async () => {},
}));

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

beforeEach(() => {
  mockRequest.mockReset();
  mockLocalTranslate.mockReset();
  replacementAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => replacementAlert.mockRestore());
afterAll(() => mockConnection.close());

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

function input(root: ReactTestInstance, id: string) {
  const node = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!node) throw new Error(`Expected input ${id}.`);
  return node;
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  await act(async () => input(root, id).props.onChangeText(text));
}

function message(
  root: ReactTestInstance,
  key: Parameters<typeof translate>[0],
) {
  return root.findAll(
    node =>
      typeof node.type === 'string' && node.props.children === translate(key),
  );
}

async function openReader(
  root: ReactTestInstance,
  source = 'A habit takes time. Try again.',
) {
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Luyện dịch');
  await enter(root, 'library.editor.input.source', source);
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
}

test('Reader chỉ thay bản dịch khi lưu và phản ánh song ngữ', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.bilingual');
  expect(message(root, 'reader.translationMissing').length).toBeGreaterThan(0);
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.edit');
  await enter(root, 'translation.editor.input', 'Thói quen cần thời gian.');
  await click(root, 'translation.editor.save');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
  expect(mockRequest).not.toHaveBeenCalled();

  await click(root, 'reader.translation.action');
  await click(root, 'reader.translation.action');
  expect(mockLocalTranslate).not.toHaveBeenCalled();

  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.edit');
  mockLocalTranslate.mockResolvedValueOnce(
    'Cần thời gian để hình thành thói quen.',
  );
  await click(root, 'translation.editor.suggest');
  expect(input(root, 'translation.editor.input').props.value).toBe(
    'Thói quen cần thời gian.',
  );
  expect(findNative(root, 'translation.editor.preview')[0].props.children).toBe(
    'Cần thời gian để hình thành thói quen.',
  );
  await click(root, 'translation.editor.apply');
  const replacement =
    replacementAlert.mock.calls[replacementAlert.mock.calls.length - 1][2]?.[1]
      ?.onPress;
  if (!replacement)
    throw new Error('Expected explicit replacement confirmation.');
  await act(async () => {
    replacement();
  });
  await act(async () => root.findByType(Modal).props.onRequestClose());
  await click(root, 'translation.editor.discard');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
});

test('Reader lọc bản dịch theo câu, ghi chú và giữ bộ lọc khi đọc tập trung', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.edit');
  await enter(root, 'translation.editor.input', 'Bản dịch thứ nhất.');
  await click(root, 'translation.editor.save');
  await click(root, 'reader.select');
  await click(root, 'reader.annotation.word.0');
  await enter(root, 'reader.annotation.note', 'Ghi chú riêng');
  await click(root, 'reader.annotation.save');
  await click(root, 'reader.next');
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.edit');
  await enter(root, 'translation.editor.input', 'Bản dịch thứ hai.');
  await click(root, 'translation.editor.save');

  function hasText(text: string) {
    return (
      root.findAll(
        node => typeof node.type === 'string' && node.props.children === text,
      ).length > 0
    );
  }

  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.current');
  expect(hasText('Bản dịch thứ nhất.')).toBe(false);
  expect(hasText('Bản dịch thứ hai.')).toBe(true);
  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.notes');
  expect(hasText('Bản dịch thứ nhất.')).toBe(true);
  expect(hasText('Bản dịch thứ hai.')).toBe(false);
  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.bilingual');
  expect(hasText('Bản dịch thứ nhất.')).toBe(true);
  expect(hasText('Bản dịch thứ hai.')).toBe(true);
  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.original');
  expect(hasText('Bản dịch thứ nhất.')).toBe(false);
  expect(hasText('Bản dịch thứ hai.')).toBe(false);

  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.notes');
  await click(root, 'reader.font');
  await click(root, 'reader.focus.enter');
  expect(findNative(root, 'reader.controls.toggle')).toHaveLength(0);
  expect(findNative(root, 'reader.sentenceTools.open')).toHaveLength(0);
  expect(findNative(root, 'reader.next')).toHaveLength(0);
  expect(hasText('Bản dịch thứ nhất.')).toBe(true);
  await click(root, 'reader.focus.exit');
  await click(root, 'reader.controls.toggle');
  expect(
    findNative(root, 'reader.mode.notes')[0].props.accessibilityState,
  ).toMatchObject({ checked: true });
  await click(root, 'reader.mode.notes');
  await click(root, 'reader.audio.article');
  expect(findNative(root, 'reader.audio.material.offlineSetup')).toHaveLength(
    1,
  );
  await click(root, 'reader.audio.article');
  await click(root, 'reader.audio.quick');
  expect(findNative(root, 'reader.audio.material.panel')).toHaveLength(0);
  expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
  expect(findNative(root, 'reader.audio.provider.setup')).toHaveLength(1);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('Reader dùng loa trực tiếp và hướng dẫn cài giọng khi thiếu model', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.audio.quick');
  expect(findNative(root, 'reader.audio.provider.setup')).toHaveLength(1);
  expect(findNative(root, 'sampleAudio.generate')).toHaveLength(0);
  expect(mockRequest).not.toHaveBeenCalled();
  expect(findNative(root, 'reader.audio.open')).toHaveLength(0);
  expect(findNative(root, 'sampleAudio.root')).toHaveLength(0);
  await click(root, 'app.popup.dismiss');

  await click(root, 'reader.audio.article');
  await click(root, 'reader.audio.material.offlineSetup');
  expect(findNative(root, 'offlineTts.lesson.root')).toHaveLength(1);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('Reader ưu tiên nghĩa tự ghi khi câu có bản dịch AI và cho mở lại bản dịch', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root, 'A routine starts today. Keep going.');
  mockLocalTranslate.mockResolvedValueOnce('Bản dịch AI.');
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.quick');
  expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Bản dịch AI.',
  );

  await click(root, 'reader.select');
  await click(root, 'reader.annotation.word.2');
  await enter(root, 'reader.annotation.note', 'Nếp sinh hoạt');
  await click(root, 'reader.annotation.save');
  expect(findNative(root, 'reader.annotation.inline.2')[0].props.children).toBe(
    'Nếp sinh hoạt',
  );
  expect(findNative(root, 'reader.translation.current')).toHaveLength(0);
  await click(root, 'reader.controls.toggle');
  await click(root, 'reader.mode.notes');
  expect(findNative(root, 'reader.translation.current')).toHaveLength(0);
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.toggle');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Bản dịch AI.',
  );
});

test('dịch nhanh từ công cụ câu, ẩn/hiện bản dịch và chọn dịch từng từ để lưu', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Dịch nhanh');
  await enter(
    root,
    'library.editor.input.source',
    'Consistency builds skill. Practice daily.',
  );
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');

  // The explicit quick action commits a new machine translation without an editor.
  mockLocalTranslate.mockResolvedValueOnce('Sự kiên trì tạo nên kỹ năng.');
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.quick');
  expect(findNative(root, 'translation.editor.root')).toHaveLength(0);
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Sự kiên trì tạo nên kỹ năng.',
  );

  // Toggle hide / show translation immediately.
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.toggle');
  expect(findNative(root, 'reader.translation.current')).toHaveLength(0);
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.toggle');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Sự kiên trì tạo nên kỹ năng.',
  );

  await click(root, 'reader.select');
  await click(root, 'reader.annotation.word.0');
  expect(findNative(root, 'reader.annotation.explainKeyword')).toHaveLength(0);
  await click(root, 'reader.annotation.vocabulary');
  await enter(root, 'vocabulary.editor.meaning', 'sự kiên trì');
  await click(root, 'vocabulary.editor.save');
  const words = await mockConnection.database.execute(
    "SELECT surface_form FROM vocabulary WHERE surface_form = 'Consistency'",
  );
  expect(words.rows).toHaveLength(1);
});
