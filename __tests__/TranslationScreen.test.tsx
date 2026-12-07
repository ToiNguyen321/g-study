/// <reference types="node" />

import { createHash as mockCreateHash } from 'node:crypto';
import { Alert, AppState, Modal, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import type { Spec } from '@/specs/NativeGStudyGemini';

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
const mockRequest = jest.fn<Promise<string>, Parameters<Spec['request']>>();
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

jest.mock('@/app/feature-flags', () => ({ isGeminiAvailable: () => true }));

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

beforeEach(() => {
  mockRequest.mockReset();
  mockLocalTranslate.mockReset();
  replacementAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => replacementAlert.mockRestore());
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
  ).toMatchObject({ selected: true });
  await click(root, 'reader.mode.notes');
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.gemini');
  await click(root, 'reader.audio.material.open');
  expect(findNative(root, 'reader.audio.material.cached')).toHaveLength(1);
  expect(findNative(root, 'reader.audio.material.generate')).toHaveLength(1);
  await click(root, 'reader.audio.material.jump');
  await enter(root, 'reader.audio.material.sentence.input', '2');
  await click(root, 'reader.audio.material.sentence.submit');
  expect(
    message(root, 'reader.audio.material.sentenceMissing').length,
  ).toBeGreaterThan(0);
  expect(mockRequest).not.toHaveBeenCalled();
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.sentence.open');
  expect(findNative(root, 'reader.audio.material.panel')).toHaveLength(0);
  expect(findNative(root, 'sampleAudio.root')).toHaveLength(1);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('Reader chọn nguồn KittenTTS rõ ràng và giữ lựa chọn trong phiên', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.audio.open');
  await click(root, 'reader.audio.provider.kitten');
  await click(root, 'reader.audio.sentence.open');
  expect(findNative(root, 'reader.audio.provider.setup')).toHaveLength(1);
  expect(findNative(root, 'sampleAudio.generate')).toHaveLength(0);
  expect(mockRequest).not.toHaveBeenCalled();

  await click(root, 'reader.audio.open');
  expect(
    findNative(root, 'reader.audio.provider.kitten')[0].props
      .accessibilityState,
  ).toMatchObject({ selected: true });
  await click(root, 'reader.audio.material.open');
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
  expect(findNative(root, 'translation.editor.preview')).toHaveLength(1);
  await click(root, 'translation.editor.applyAndSave');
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

test('đổi từ đang chọn bỏ qua phản hồi giải nghĩa từ lựa chọn cũ', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.select');
  await click(root, 'reader.annotation.word.2');
  let finishPrevious!: (response: string) => void;
  mockRequest.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finishPrevious = resolve;
      }),
  );
  await click(root, 'reader.annotation.explainKeyword');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await click(root, 'reader.annotation.word.8');
  await act(async () =>
    finishPrevious(wire({ normalizedForm: 'habit', meaning: 'thói quen' })),
  );
  expect(findNative(root, 'reader.annotation.keywordPreview')).toHaveLength(0);

  mockRequest.mockResolvedValueOnce(
    wire({ normalizedForm: 'takes', meaning: 'cần' }),
  );
  await click(root, 'reader.annotation.explainKeyword');
  expect(
    findNative(root, 'reader.annotation.keywordMeaning')[0].props.children,
  ).toBe('cần');
});

test('luyện Việt → Anh từ bản dịch đã lưu, giữ bài nộp khi Gemini lỗi và thử lại cùng bài', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await openReader(root);
  await click(root, 'reader.practice.open');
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
  await skipOnboarding(root);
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
    (
      await mockConnection.database.execute(
        "SELECT sense.id FROM vocabulary_senses sense JOIN vocabulary word ON word.id = sense.vocabulary_id WHERE word.normalized_form = 'habit'",
      )
    ).rows,
  ).toHaveLength(0);
  await click(root, 'vocabulary.editor.apply');
  await enter(root, 'vocabulary.editor.meaning', 'Thói quen hằng ngày');
  await click(root, 'vocabulary.editor.save');
  expect(
    (
      await mockConnection.database.execute(
        "SELECT sense.meaning FROM vocabulary_senses sense JOIN vocabulary word ON word.id = sense.vocabulary_id WHERE word.normalized_form = 'habit'",
      )
    ).rows,
  ).toEqual([{ meaning: 'Thói quen hằng ngày' }]);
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

  // Local translation previews first; only an explicit save reveals it in Reader.
  mockLocalTranslate.mockResolvedValueOnce('Sự kiên trì tạo nên kỹ năng.');
  await click(root, 'reader.sentenceTools.open');
  await click(root, 'reader.translation.quick');
  expect(findNative(root, 'translation.editor.preview')).toHaveLength(1);
  await click(root, 'translation.editor.applyAndSave');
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

  // Translate only a single keyword ("Consistency") and save to Vocabulary in 1 tap.
  await click(root, 'reader.select');
  await click(root, 'reader.annotation.word.0');
  mockRequest.mockResolvedValueOnce(
    wire({
      normalizedForm: 'consistency',
      meaning: 'sự kiên trì',
      phonetic: '/kənˈsɪs.tən.si/',
      partOfSpeech: 'noun',
    }),
  );
  await click(root, 'reader.annotation.explainKeyword');
  expect(
    findNative(root, 'reader.annotation.keywordMeaning')[0].props.children,
  ).toBe('sự kiên trì');
  await click(root, 'reader.annotation.quickSaveKeyword');
  expect(
    (
      await mockConnection.database.execute(
        "SELECT meaning FROM vocabulary_senses WHERE meaning = 'sự kiên trì'",
      )
    ).rows,
  ).toEqual([{ meaning: 'sự kiên trì' }]);
});

let previousAppState: typeof AppState.currentState;
beforeEach(() => {
  // Keep the adapter's real 30-second idle policy, but advance its clock after
  // the rendered app unmounts instead of leaving a Node timer alive between tests.
  jest.useFakeTimers({
    doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'],
  });
  previousAppState = AppState.currentState;
  AppState.currentState = 'active';
});
afterEach(async () => {
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
  jest.useRealTimers();
  AppState.currentState = previousAppState;
});
