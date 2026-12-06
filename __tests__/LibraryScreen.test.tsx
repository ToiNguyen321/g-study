import { Modal, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import en from '@/locales/en.json';
import { translate } from '@/locales/i18n';
import vi from '@/locales/vi.json';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
let mockFailNextList = false;
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => ({
    ...mockConnection.database,
    async execute(
      sql: string,
      parameters?: Parameters<typeof mockConnection.database.execute>[1],
    ) {
      if (mockFailNextList && sql.includes('ORDER BY updated_at DESC')) {
        mockFailNextList = false;
        throw new Error('Test storage failure');
      }
      return mockConnection.database.execute(sql, parameters);
    },
  }),
}));

afterAll(() => mockConnection.close());

async function enter(root: ReactTestInstance, testID: string, value: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === testID);
  if (input === undefined) {
    throw new Error('Expected library text input.');
  }
  await act(async () => {
    input.props.onChangeText(value);
  });
}

function hasText(root: ReactTestInstance, text: string) {
  return (
    root.findAll(
      node => typeof node.type === 'string' && node.props.children === text,
    ).length > 0
  );
}

test('hai từ điển JSON có cùng bộ khóa và tiếng Việt vẫn là mặc định', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(vi).sort());
  expect(translate('library.title')).toBe('Thư viện');
  expect(translate('library.title', 'en')).toBe('Library');
});

test('cho thử lại khi đọc danh sách từ bộ nhớ local thất bại', async () => {
  mockFailNextList = true;
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (library === undefined) {
    throw new Error('Expected the Library tab.');
  }
  await press(library);
  expect(hasText(root, translate('library.storageError'))).toBe(true);
  await press(findNative(root, 'library.button.retry')[0]);
  expect(hasText(root, translate('library.storageError'))).toBe(false);
});

test('từ Thư viện mở editor, lưu xem trước, tìm lại và xác nhận khi đóng bản nháp', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (library === undefined) {
    throw new Error('Expected the Library tab.');
  }
  await press(library);
  expect(findNative(root, 'library.empty')).toHaveLength(1);

  await press(findNative(root, 'library.button.add')[0]);
  await press(findNative(root, 'library.editor.save')[0]);
  expect(hasText(root, translate('library.editor.titleRequired'))).toBe(true);
  await enter(root, 'library.editor.input.title', 'Tài liệu thử');
  await enter(
    root,
    'library.editor.input.source',
    '  One sentence. Two sentences!  ',
  );
  await enter(root, 'library.editor.input.tags', 'Tiếng Anh, bài thử');
  await press(findNative(root, 'library.editor.save')[0]);
  expect(findNative(root, 'library.preview.root')).toHaveLength(1);
  expect(findNative(root, 'library.preview.source')[0].props.children).toBe(
    '  One sentence. Two sentences!  ',
  );
  await press(findNative(root, 'library.preview.done')[0]);

  await enter(root, 'library.input.search', 'TIẾNG ANH');
  expect(hasText(root, 'Tài liệu thử')).toBe(true);
  const openMenu = () => {
    const menu = findByRole(root, 'button').find(
      node =>
        node.props.accessibilityLabel === translate('library.moreActions'),
    );
    if (menu === undefined) {
      throw new Error('Expected a material actions button.');
    }
    return press(menu);
  };
  await openMenu();
  const edit = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.edit'),
  );
  if (edit === undefined) {
    throw new Error('Expected an edit action.');
  }
  await press(edit);
  await enter(root, 'library.editor.input.source', 'New draft.');
  await press(findNative(root, 'library.editor.save')[0]);
  expect(hasText(root, translate('library.editor.confirmSource'))).toBe(true);
  await act(async () => {
    root.findByType(Modal).props.onRequestClose();
  });
  expect(hasText(root, translate('library.editor.confirmDiscard'))).toBe(true);
  await press(findNative(root, 'library.editor.discard')[0]);
  expect(findNative(root, 'library.editor.root')).toHaveLength(0);

  await openMenu();
  const archive = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.archive'),
  );
  if (archive === undefined) {
    throw new Error('Expected an archive action.');
  }
  await press(archive);
  expect(hasText(root, 'Tài liệu thử')).toBe(false);
  await press(findNative(root, 'library.filter.archived')[0]);
  expect(hasText(root, 'Tài liệu thử')).toBe(true);
  await openMenu();
  const restore = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.restore'),
  );
  if (restore === undefined) {
    throw new Error('Expected a restore action.');
  }
  await press(restore);
  expect(hasText(root, 'Tài liệu thử')).toBe(false);

  await press(findNative(root, 'library.filter.active')[0]);
  await openMenu();
  const deleteButton = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.delete'),
  );
  if (!deleteButton) throw new Error('Expected a delete action.');
  await press(deleteButton);
  await press(findNative(root, 'library.delete.cancel')[0]);
  expect(hasText(root, 'Tài liệu thử')).toBe(true);

  await openMenu();
  const deleteConfirmTrigger = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('library.delete'),
  );
  if (!deleteConfirmTrigger) throw new Error('Expected a delete action.');
  await press(deleteConfirmTrigger);
  await press(findNative(root, 'library.delete.confirm')[0]);
  expect(hasText(root, 'Tài liệu thử')).toBe(false);
  await press(findNative(root, 'library.filter.archived')[0]);
  expect(hasText(root, 'Tài liệu thử')).toBe(false);
  const {
    rows: [material],
  } = await mockConnection.database.execute(
    'SELECT id, deleted_at FROM materials WHERE title = ?',
    ['Tài liệu thử'],
  );
  expect(typeof material.deleted_at).toBe('string');
  const { rows: segments } = await mockConnection.database.execute(
    'SELECT id FROM segments WHERE material_id = ?',
    [String(material.id)],
  );
  expect(segments).toHaveLength(2);
});
