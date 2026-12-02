import { Modal, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === id);
  if (!input) {
    throw new Error(`Expected input ${id}`);
  }
  await act(async () => input.props.onChangeText(text));
}

test('mở Reader từ preview, chọn từ thứ hai và giữ tiến độ khi quay lại', async () => {
  const root = await render(<App />);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (!library) {
    throw new Error('Expected Library tab.');
  }
  await press(library);
  await press(findNative(root, 'library.button.add')[0]);
  await enter(root, 'library.editor.input.title', 'Reader test');
  await enter(root, 'library.editor.input.source', 'First. 🙂 Go go.');
  await press(findNative(root, 'library.editor.save')[0]);
  await press(findNative(root, 'library.preview.read')[0]);

  expect(findNative(root, 'reader.screen.root')).toHaveLength(1);
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 1/2`,
  );
  expect(
    findNative(root, 'reader.previous')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await press(findNative(root, 'reader.next')[0]);
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
  expect(
    findNative(root, 'reader.next')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await press(findNative(root, 'reader.select')[0]);

  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('go');
  await enter(root, 'reader.annotation.note', 'second token');
  await press(findNative(root, 'reader.annotation.save')[0]);
  expect(findNative(root, 'reader.annotation.sheet')).toHaveLength(0);
  expect(findNative(root, 'reader.annotation.inline.6')[0].props.children).toBe(
    'second token',
  );
  expect(findNative(root, 'reader.annotation.inline.9')).toHaveLength(0);

  expect(
    (
      await mockConnection.database.execute(
        'SELECT start_offset, end_offset, selected_text FROM annotations',
      )
    ).rows,
  ).toEqual([{ start_offset: 6, end_offset: 8, selected_text: 'go' }]);

  await press(findNative(root, 'reader.annotation.open')[0]);
  await enter(root, 'reader.annotation.note', 'draft');
  await act(async () => root.findByType(Modal).props.onRequestClose());
  expect(findNative(root, 'reader.annotation.confirm')).toHaveLength(1);
  await press(findNative(root, 'reader.annotation.confirm')[0]);
  expect(findNative(root, 'reader.annotation.sheet')).toHaveLength(0);

  await press(findNative(root, 'reader.header.back')[0]);
  const open = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.read'),
  );
  if (!open) {
    throw new Error('Expected Reader action.');
  }
  await press(open);
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
  expect(
    findNative(root, 'reader.annotation.open')[0].props.accessibilityLabel,
  ).toContain('second token');

  await press(findNative(root, 'reader.annotation.open')[0]);
  await press(findNative(root, 'reader.annotation.delete')[0]);
  await press(findNative(root, 'reader.annotation.confirm')[0]);
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(0);
});

test('chọn cụm, đổi cỡ chữ và cập nhật Reader khi sửa văn bản nguồn', async () => {
  const root = await render(<App />);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (!library) {
    throw new Error('Expected Library tab.');
  }
  await press(library);
  await press(findNative(root, 'library.button.add')[0]);
  await enter(root, 'library.editor.input.title', 'Version test');
  await enter(root, 'library.editor.input.source', 'Alpha beta gamma.');
  await press(findNative(root, 'library.editor.save')[0]);
  await press(findNative(root, 'library.preview.read')[0]);

  await press(findNative(root, 'reader.select')[0]);
  await press(findNative(root, 'reader.annotation.word.0')[0]);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('Alpha beta');
  await press(findNative(root, 'reader.annotation.highlight')[0]);
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(1);

  await press(findNative(root, 'reader.font')[0]);
  await press(findNative(root, 'reader.font.22')[0]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT reading_font_size FROM app_settings',
      )
    ).rows,
  ).toEqual([{ reading_font_size: 22 }]);
  await press(findNative(root, 'reader.font')[0]);
  await press(findNative(root, 'reader.spacing.wide')[0]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT reading_line_spacing FROM app_settings',
      )
    ).rows,
  ).toEqual([{ reading_line_spacing: 'wide' }]);

  await press(findNative(root, 'reader.edit')[0]);
  await enter(root, 'library.editor.input.title', 'Version updated');
  await enter(
    root,
    'library.editor.input.source',
    'Fresh source. Second sentence.',
  );
  await press(findNative(root, 'library.editor.save')[0]);
  await press(findNative(root, 'library.editor.saveVersion')[0]);
  await press(findNative(root, 'library.preview.done')[0]);
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 1/2`,
  );
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        "SELECT selected_text FROM annotations WHERE kind = 'highlight'",
      )
    ).rows,
  ).toEqual([{ selected_text: 'Alpha beta' }]);
  await press(findNative(root, 'reader.header.back')[0]);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === 'Version updated',
    ).length,
  ).toBeGreaterThan(0);
});
