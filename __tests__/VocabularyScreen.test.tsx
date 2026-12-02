import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());

async function tap(root: ReactTestInstance, id: string) {
  const [element] = findNative(root, id);
  if (!element) {
    throw new Error(`Expected ${id}.`);
  }
  await press(element);
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === id);
  if (!input) {
    throw new Error(`Expected input ${id}.`);
  }
  await act(async () => input.props.onChangeText(text));
}

async function openTab(root: ReactTestInstance, label: TranslationKey) {
  const tab = findByRole(root, 'tab').find(
    node => node.props.accessibilityLabel === translate(label),
  );
  if (!tab) {
    throw new Error(`Expected tab ${label}.`);
  }
  await press(tab);
}

test('thêm từ offline, thêm nghĩa rồi đổi trạng thái, lưu trữ và khôi phục', async () => {
  const root = await render(<App />);
  await openTab(root, 'vocabulary.title');
  await tap(root, 'vocabulary.add');
  await tap(root, 'vocabulary.editor.save');
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('vocabulary.error.termRequired'),
    ).length,
  ).toBeGreaterThan(0);
  await enter(root, 'vocabulary.editor.term', 'learning');
  await tap(root, 'vocabulary.editor.save');
  await tap(root, 'vocabulary.open');
  expect(findNative(root, 'vocabulary.detail')).toHaveLength(1);
  await tap(root, 'vocabulary.detail.addSense');
  await enter(root, 'vocabulary.editor.meaning', 'học tập');
  await tap(root, 'vocabulary.editor.save');
  await tap(root, 'vocabulary.detail.status');
  await tap(root, 'vocabulary.detail.status.familiar');
  await tap(root, 'vocabulary.detail.archive');
  await tap(root, 'vocabulary.detail.confirmArchive');
  expect(findNative(root, 'vocabulary.detail.status')).toHaveLength(0);
  await tap(root, 'vocabulary.detail.header.back');
  expect(findNative(root, 'vocabulary.open')).toHaveLength(0);
  await tap(root, 'vocabulary.archiveFilter');
  await tap(root, 'vocabulary.open');
  await tap(root, 'vocabulary.detail.archive');
  await tap(root, 'vocabulary.detail.confirmArchive');
  await tap(root, 'vocabulary.detail.header.back');
  await tap(root, 'vocabulary.activeFilter');
  await enter(root, 'vocabulary.search', 'HỌC TẬP');
  await tap(root, 'vocabulary.statusFilter');
  await tap(root, 'vocabulary.filter.familiar');
  expect(findNative(root, 'vocabulary.open')).toHaveLength(1);
});

test('lưu từ lặp từ Reader, hủy lần đầu, gắn nghĩa cũ và mở lại đúng câu', async () => {
  const root = await render(<App />);
  await openTab(root, 'library.title');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Tài liệu từ vựng');
  await enter(root, 'library.editor.input.source', 'Intro. 🙂 Go go.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
  await tap(root, 'reader.controls.toggle');
  await tap(root, 'reader.next');
  await tap(root, 'reader.select');
  await tap(root, 'reader.annotation.word.6');
  await tap(root, 'reader.annotation.vocabulary');
  await tap(root, 'app.modal.dismiss');
  expect(
    (
      await mockConnection.database.execute(
        "SELECT id FROM vocabulary WHERE normalized_form = 'go'",
      )
    ).rows,
  ).toHaveLength(0);

  await tap(root, 'reader.select');
  await tap(root, 'reader.annotation.word.6');
  await tap(root, 'reader.annotation.vocabulary');
  await enter(root, 'vocabulary.editor.meaning', 'đi');
  await tap(root, 'vocabulary.editor.save');
  expect(findNative(root, 'reader.vocabulary.status')).toHaveLength(1);

  await tap(root, 'reader.select');
  await tap(root, 'reader.annotation.word.3');
  await tap(root, 'reader.annotation.vocabulary');
  if (!findNative(root, 'vocabulary.duplicate').length) {
    await tap(root, 'vocabulary.editor.save');
  }
  expect(findNative(root, 'vocabulary.duplicate')).toHaveLength(1);
  await tap(root, 'vocabulary.duplicate.existingSense');
  await tap(root, 'vocabulary.editor.save');
  expect(
    (
      await mockConnection.database.execute(
        'SELECT start_offset, end_offset, selected_text FROM vocabulary_occurrences ORDER BY start_offset',
      )
    ).rows,
  ).toEqual([
    { start_offset: 3, end_offset: 5, selected_text: 'Go' },
    { start_offset: 6, end_offset: 8, selected_text: 'go' },
  ]);
  await tap(root, 'reader.previous');
  await tap(root, 'reader.header.back');
  await openTab(root, 'vocabulary.title');
  await enter(root, 'vocabulary.search', 'go');
  await tap(root, 'vocabulary.open');
  await tap(root, 'vocabulary.detail.source');
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
});
