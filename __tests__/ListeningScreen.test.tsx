/// <reference types="node" />

import { TextInput } from 'react-native';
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
const mockNetworkRequest = jest.fn();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

function field(root: ReactTestInstance, id: string) {
  const node = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!node) throw new Error(`Expected field ${id}.`);
  return node;
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  await act(async () => field(root, id).props.onChangeText(text));
}

test('mở S10 từ Reader, ẩn câu gốc, giữ nháp, chấm offline và mở S12 theo bài', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  )!;
  await press(library);
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Chép chính tả');
  await enter(root, 'library.editor.input.source', 'Good morning. Try again.');
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.practice.open');
  await click(root, 'reader.practice.listening');
  expect(findNative(root, 'listening.screen.root')).toHaveLength(1);
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  expect(
    (await mockConnection.database.execute('SELECT id FROM practice_attempts'))
      .rows,
  ).toEqual([]);

  await click(root, 'listening.mode.dictation');
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  await enter(root, 'listening.answer', 'good');
  await click(root, 'listening.draft.save');
  await enter(root, 'listening.answer', 'good changed');
  await click(root, 'listening.next');
  expect(findNative(root, 'listening.discard')).toHaveLength(1);
  await click(root, 'listening.discard');
  expect(field(root, 'listening.answer').props.value).toBe('');
  expect(findNative(root, 'listening.position')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
  await click(root, 'listening.previous');
  expect(field(root, 'listening.answer').props.value).toBe('good');
  await click(root, 'listening.transcript.toggle');
  expect(findNative(root, 'listening.transcript')[0].props.children).toBe(
    'Good morning.',
  );
  await click(root, 'listening.transcript.toggle');
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  expect(findNative(root, 'listening.assisted')).toHaveLength(1);

  await click(root, 'listening.submit');
  expect(findNative(root, 'listening.result.score')[0].props.children).toBe(
    '50%',
  );
  expect(findNative(root, 'listening.result.edit.missing')).toHaveLength(1);
  expect(
    findNative(root, 'listening.result.transcript')[0].props.children,
  ).toBe('Good morning.');
  expect(findNative(root, 'listening.result.assisted')).toHaveLength(1);
  expect(mockNetworkRequest).not.toHaveBeenCalled();

  await click(root, 'listening.result.audio');
  const resultScreen = findNative(root, 'listening.result.root')[0];
  expect(findNative(resultScreen, 'sampleAudio.root')).toHaveLength(1);
  expect(findNative(resultScreen, 'sampleAudio.generate')).toHaveLength(0);
  await click(root, 'listening.result.repeat');
  expect(field(root, 'listening.answer').props.value).toBe('');
  expect(findNative(root, 'listening.assisted')).toHaveLength(0);
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  await click(root, 'listening.submit');
  expect(findNative(root, 'listening.result.score')[0].props.children).toBe(
    '0%',
  );
  expect(findNative(root, 'listening.result.assisted')).toHaveLength(0);
  expect(mockNetworkRequest).not.toHaveBeenCalled();
  expect(
    (await mockConnection.database.execute('SELECT provider FROM assessments'))
      .rows,
  ).toEqual([{ provider: 'local' }, { provider: 'local' }]);
});

test('listening retains the transcript choice across sentences while dictation hides each new sentence', async () => {
  const root = await render(<App />);
  await skipOnboarding(root);
  await click(root, 'navigation.tab.library');
  await click(root, 'library.button.add');
  await enter(
    root,
    'library.editor.input.title',
    'Persistent listening reveal',
  );
  await enter(
    root,
    'library.editor.input.source',
    'First sentence. Second sentence.',
  );
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.practice.open');
  await click(root, 'reader.practice.listening');
  await click(root, 'listening.transcript.toggle');
  expect(findNative(root, 'listening.transcript')[0].props.children).toBe(
    'First sentence.',
  );
  const player = findNative(root, 'sampleAudio.root')[0];
  await click(root, 'listening.next');
  expect(findNative(root, 'listening.transcript')[0].props.children).toBe(
    'Second sentence.',
  );
  expect(findNative(root, 'sampleAudio.root')[0]).toBe(player);
  await click(root, 'listening.previous');
  expect(findNative(root, 'listening.transcript')[0].props.children).toBe(
    'First sentence.',
  );
  await click(root, 'listening.mode.dictation');
  const dictationPlayer = findNative(root, 'sampleAudio.root')[0];
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  await click(root, 'listening.transcript.toggle');
  expect(findNative(root, 'listening.transcript')[0].props.children).toBe(
    'First sentence.',
  );
  await click(root, 'listening.next');
  expect(findNative(root, 'listening.transcript')).toHaveLength(0);
  expect(field(root, 'listening.answer').props.value).toBe('');
  expect(findNative(root, 'sampleAudio.root')[0]).toBe(dictationPlayer);
});
