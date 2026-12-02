/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import { Modal, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import type { Spec } from '@/specs/NativeGStudyGemini';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
const mockRequest = jest.fn<Promise<string>, Parameters<Spec['request']>>();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => 'fixture-key-id',
  request: (...args: Parameters<Spec['request']>) => mockRequest(...args),
  cancel: jest.fn(),
  digest: async (text: string) =>
    mockCreateHash('sha256').update(text).digest('hex'),
}));

beforeEach(() => mockRequest.mockReset());
afterAll(() => mockConnection.close());

function wire(output: unknown) {
  return JSON.stringify({
    status: 200,
    body: JSON.stringify({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify(output) }] },
        },
      ],
    }),
  });
}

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

async function openReader(root: ReactTestInstance) {
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Luyện dịch');
  await enter(
    root,
    'library.editor.input.source',
    'A habit takes time. Try again.',
  );
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
}

test('Reader chỉ thay bản dịch khi lưu và phản ánh song ngữ', async () => {
  const root = await render(<App />);
  await openReader(root);
  await click(root, 'reader.mode.bilingual');
  expect(message(root, 'reader.translationMissing').length).toBeGreaterThan(0);
  await click(root, 'reader.translation.edit');
  await enter(root, 'translation.editor.input', 'Thói quen cần thời gian.');
  await click(root, 'translation.editor.save');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
  expect(mockRequest).not.toHaveBeenCalled();

  await click(root, 'reader.translation.edit');
  mockRequest.mockResolvedValueOnce(
    wire({ translatedText: 'Cần thời gian để hình thành thói quen.' }),
  );
  await click(root, 'translation.editor.suggest');
  expect(input(root, 'translation.editor.input').props.value).toBe(
    'Thói quen cần thời gian.',
  );
  expect(findNative(root, 'translation.editor.preview')[0].props.children).toBe(
    'Cần thời gian để hình thành thói quen.',
  );
  await click(root, 'translation.editor.apply');
  await act(async () => root.findByType(Modal).props.onRequestClose());
  await click(root, 'translation.editor.discard');
  expect(findNative(root, 'reader.translation.current')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
});

test('luyện Việt → Anh từ bản dịch đã lưu, giữ bài nộp khi Gemini lỗi và thử lại cùng bài', async () => {
  const root = await render(<App />);
  await openReader(root);
  await click(root, 'reader.practice.translation');
  expect(findNative(root, 'translation.prompt')[0].props.children).toBe(
    'A habit takes time.',
  );
  await enter(root, 'translation.answer', 'Tập thói quen cần thời gian.');
  await click(root, 'translation.draft.save');
  expect(message(root, 'translation.draftSaved')).toHaveLength(1);
  await enter(root, 'translation.answer', 'Chưa lưu.');
  await click(root, 'translation.direction.reverse');
  expect(message(root, 'translation.discard')).toHaveLength(1);
  await click(root, 'translation.discard');

  expect(message(root, 'translation.missingReverse')).toHaveLength(1);
  await click(root, 'translation.reverse.addSource');
  await enter(root, 'translation.editor.input', 'Thói quen cần thời gian.');
  await click(root, 'translation.editor.save');
  expect(findNative(root, 'translation.prompt')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
  await enter(root, 'translation.answer', 'A habit takes time.');
  await click(root, 'translation.submit');
  expect(findNative(root, 'translation.result.answer')[0].props.children).toBe(
    'A habit takes time.',
  );
  expect(mockRequest).not.toHaveBeenCalled();

  mockRequest.mockRejectedValueOnce({ code: 'offline' });
  await click(root, 'translation.grade');
  expect(message(root, 'settings.gemini.error.offline')).toHaveLength(1);
  expect(findNative(root, 'translation.score')).toHaveLength(0);
  mockRequest.mockResolvedValueOnce(
    wire({
      summary: 'Đúng nghĩa và tự nhiên.',
      score: null,
      metrics: {},
      errors: [],
      suggestions: [],
    }),
  );
  await click(root, 'translation.grade');
  expect(findNative(root, 'translation.score')).toHaveLength(0);
  expect(findNative(root, 'translation.assessment')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id FROM practice_attempts WHERE status = 'submitted'",
      )
    ).rows,
  ).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT attempt_id FROM assessments',
      )
    ).rows,
  ).toEqual(
    (
      await mockConnection.database.execute(
        "SELECT id AS attempt_id FROM practice_attempts WHERE status = 'submitted'",
      )
    ).rows,
  );
  await click(root, 'translation.result.header.back');
  await click(root, 'translation.direction.forward');
  expect(input(root, 'translation.answer').props.value).toBe(
    'Tập thói quen cần thời gian.',
  );
  await click(root, 'translation.direction.reverse');
  await click(root, 'translation.result.open');
  await click(root, 'translation.result.repeat');
  expect(input(root, 'translation.answer').props.value).toBe('');
  expect(findNative(root, 'translation.prompt')[0].props.children).toBe(
    'Thói quen cần thời gian.',
  );
  await enter(root, 'translation.answer', 'It takes time to form a habit.');
  await click(root, 'translation.submit');
  await click(root, 'translation.result.repeat');
  expect(input(root, 'translation.answer').props.value).toBe('');
});

test('gợi ý nghĩa Gemini trong form từ giữ bản nhập khi lỗi, chỉ ghi sau khi áp dụng và lưu', async () => {
  const root = await render(<App />);
  const tab = findByRole(root, 'tab').find(
    item => item.props.accessibilityLabel === translate('vocabulary.title'),
  )!;
  await press(tab);
  await click(root, 'vocabulary.add');
  await enter(root, 'vocabulary.editor.term', 'habit');
  await enter(root, 'vocabulary.editor.meaning', 'Nghĩa tự nhập');
  mockRequest.mockRejectedValueOnce({ code: 'offline' });
  await click(root, 'vocabulary.editor.suggest');
  expect(input(root, 'vocabulary.editor.meaning').props.value).toBe(
    'Nghĩa tự nhập',
  );
  mockRequest.mockResolvedValueOnce(
    wire({ normalizedForm: 'habit', meaning: 'Thói quen' }),
  );
  await click(root, 'vocabulary.editor.suggest');
  expect(input(root, 'vocabulary.editor.meaning').props.value).toBe(
    'Nghĩa tự nhập',
  );
  expect(
    findNative(root, 'vocabulary.editor.suggestion')[0].props.children,
  ).toBe('Thói quen');
  expect(
    (await mockConnection.database.execute('SELECT id FROM vocabulary_senses'))
      .rows,
  ).toHaveLength(0);
  await click(root, 'vocabulary.editor.apply');
  await enter(root, 'vocabulary.editor.meaning', 'Thói quen hằng ngày');
  await click(root, 'vocabulary.editor.save');
  expect(
    (
      await mockConnection.database.execute(
        'SELECT meaning FROM vocabulary_senses',
      )
    ).rows,
  ).toEqual([{ meaning: 'Thói quen hằng ngày' }]);
});
