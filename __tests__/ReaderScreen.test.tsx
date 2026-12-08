import BottomSheet from '@gorhom/bottom-sheet';
import { AccessibilityInfo, FlatList, TextInput } from 'react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../App';
import { openTestDatabase } from '../test-utils/open-test-database';
import { findByRole, findNative, press, render } from '../test-utils/render';

const mockConnection = openTestDatabase();
let setReducedMotion = (_value: boolean) => {};

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());
beforeEach(() => {
  setReducedMotion = () => {};
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, 'addEventListener')
    .mockImplementation((event, listener) => {
      if (event === 'reduceMotionChanged') setReducedMotion = listener;
      return { remove: jest.fn() };
    });
});

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === id);
  if (!input) {
    throw new Error(`Expected input ${id}`);
  }
  await act(async () => input.props.onChangeText(text));
}

test('tô màu một từ bằng một thao tác và lưu đúng ngữ cảnh của bài', async () => {
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  if (!library) throw new Error('Expected Library tab.');
  await press(library);
  await press(findNative(root, 'library.button.add')[0]);
  await enter(root, 'library.editor.input.title', 'Highlight autosave');
  await enter(root, 'library.editor.input.source', 'Harbor harbor.');
  await press(findNative(root, 'library.editor.save')[0]);
  await press(findNative(root, 'library.preview.read')[0]);
  await press(findNative(root, 'reader.select')[0]);
  await press(findNative(root, 'reader.annotation.word.7')[0]);
  const [highlight] = findNative(root, 'reader.annotation.highlight');
  expect(highlight.props.accessibilityLabel).toBe(
    translate('reader.annotation.highlightAndSave'),
  );
  await press(highlight);
  expect(findNative(root, 'reader.annotation.sheet')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        `SELECT occurrence.selected_text, occurrence.start_offset, material.title
       FROM vocabulary_occurrences occurrence
       JOIN materials material ON material.id = occurrence.material_id
       WHERE material.title = ?`,
        ['Highlight autosave'],
      )
    ).rows,
  ).toEqual([
    { selected_text: 'harbor', start_offset: 7, title: 'Highlight autosave' },
  ]);
});

test('mở Reader từ preview, chọn từ thứ hai và giữ tiến độ khi quay lại', async () => {
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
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
  const scrollToIndexSpy = jest.spyOn(FlatList.prototype, 'scrollToIndex');
  const scrollToOffsetSpy = jest.spyOn(FlatList.prototype, 'scrollToOffset');
  await press(findNative(root, 'reader.next')[0]);
  const layout = (height: number) => ({
    nativeEvent: { layout: { x: 0, y: 0, width: 360, height } },
  });
  await act(async () => {
    findNative(root, 'reader.sentenceRow.0')[0].props.onLayout(layout(80));
    findNative(root, 'reader.sentenceRow.1')[0].props.onLayout(layout(160));
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
  expect(scrollToIndexSpy).toHaveBeenCalledWith(
    expect.objectContaining({ index: 1, animated: true, viewPosition: 0.12 }),
  );
  expect(scrollToIndexSpy).toHaveBeenCalledTimes(1);
  await act(async () => {
    // Repeated native layout notifications must not restart the finished scroll.
    findNative(root, 'reader.sentenceRow.1')[0].props.onLayout(layout(160));
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(scrollToIndexSpy).toHaveBeenCalledTimes(1);
  scrollToOffsetSpy.mockClear();
  await act(async () => setReducedMotion(true));
  await press(findNative(root, 'reader.previous')[0]);
  await act(async () => {
    await new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(scrollToOffsetSpy).toHaveBeenCalledWith(
    expect.objectContaining({ offset: 0, animated: false }),
  );
  expect(scrollToOffsetSpy).toHaveBeenCalledTimes(1);
  await press(findNative(root, 'reader.next')[0]);
  scrollToIndexSpy.mockRestore();
  scrollToOffsetSpy.mockRestore();
  expect(
    findNative(root, 'reader.next')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await press(findNative(root, 'reader.select')[0]);

  expect(
    findNative(root, 'reader.annotation.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  await press(findNative(root, 'reader.annotation.word.3')[0]);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('Go go');
  await press(findNative(root, 'reader.annotation.word.3')[0]);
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
        "SELECT start_offset, end_offset, selected_text FROM annotations WHERE note = 'second token'",
      )
    ).rows,
  ).toEqual([{ start_offset: 6, end_offset: 8, selected_text: 'go' }]);

  await press(findNative(root, 'reader.sentenceTools.open')[0]);
  await press(findNative(root, 'reader.annotation.open')[0]);
  await enter(root, 'reader.annotation.note', 'draft');
  await press(findNative(root, 'app.sheet.dismiss')[0]);
  expect(findNative(root, 'reader.annotation.confirm')).toHaveLength(1);
  await press(findNative(root, 'reader.annotation.confirm')[0]);
  expect(findNative(root, 'reader.annotation.sheet')).toHaveLength(0);

  await press(findNative(root, 'reader.header.back')[0]);
  const open = findByRole(root, 'button').find(
    node =>
      typeof node.props.accessibilityLabel === 'string' &&
      node.props.accessibilityLabel.includes(translate('library.read')),
  );
  if (!open) {
    throw new Error('Expected Reader action.');
  }
  await press(open);
  expect(findNative(root, 'reader.progress')[0].props.children).toBe(
    `${translate('reader.sentence')} 2/2`,
  );
  await press(findNative(root, 'reader.sentenceTools.open')[0]);
  expect(
    findNative(root, 'reader.annotation.open')[0].props.accessibilityLabel,
  ).toContain('second token');

  await press(findNative(root, 'reader.annotation.open')[0]);
  await press(findNative(root, 'reader.annotation.delete')[0]);
  await press(findNative(root, 'reader.annotation.confirm')[0]);
  await press(findNative(root, 'reader.sentenceTools.open')[0]);
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(0);
});

test('chọn cụm, đổi cỡ chữ và cập nhật Reader khi sửa văn bản nguồn', async () => {
  const root = await render(<App />);
  const [skipIntro] = findNative(root, 'onboarding.skip');
  if (skipIntro) await press(skipIntro);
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
  const sheet = root.findByType(BottomSheet);
  const { topInset, snapPoints } = sheet.props;
  expect(snapPoints).toEqual(['100%']);
  expect(sheet.props.enableDynamicSizing).toBe(false);
  await press(findNative(root, 'reader.annotation.word.0')[0]);
  await press(findNative(root, 'reader.annotation.word.11')[0]);
  expect(findNative(root, 'reader.annotation.selectedText')).toHaveLength(0);
  // Highlight is offered only for a valid selected range; other actions stay
  // visible but disabled while the selection is empty/noncontiguous.
  expect(findNative(root, 'reader.annotation.highlight')).toHaveLength(0);
  for (const action of ['save', 'vocabulary']) {
    expect(
      findNative(root, `reader.annotation.${action}`)[0].props
        .accessibilityState.disabled,
    ).toBe(true);
  }
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(root.findByType(BottomSheet)).toBe(sheet);
  expect(sheet.props.snapPoints).toBe(snapPoints);
  expect(sheet.props.topInset).toBe(topInset);
  expect(
    findNative(root, 'reader.annotation.highlight')[0].props.accessibilityState
      .disabled,
  ).toBe(false);
  // Saving a note additionally needs nonempty note text; highlighting does not.
  expect(
    findNative(root, 'reader.annotation.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('Alpha beta gamma');
  expect(
    findNative(root, 'reader.annotation.word.0')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(
    findNative(root, 'reader.annotation.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  await press(findNative(root, 'reader.annotation.word.11')[0]);
  expect(
    findNative(root, 'reader.annotation.word.0')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  expect(
    findNative(root, 'reader.annotation.word.6')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'reader.annotation.word.11')[0]);
  await press(findNative(root, 'reader.annotation.word.0')[0]);
  expect(
    findNative(root, 'reader.annotation.word.0')[0].props.accessibilityState
      .selected,
  ).toBe(false);
  expect(
    findNative(root, 'reader.annotation.word.6')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('beta gamma');
  await press(findNative(root, 'reader.annotation.word.11')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('beta');
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(findNative(root, 'reader.annotation.selectedText')).toHaveLength(0);
  expect(findNative(root, 'reader.annotation.highlight')).toHaveLength(0);
  await press(findNative(root, 'reader.annotation.word.0')[0]);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('Alpha beta');
  await press(findNative(root, 'reader.annotation.color.pink')[0]);
  await press(findNative(root, 'reader.annotation.highlight')[0]);
  await press(findNative(root, 'reader.sentenceTools.open')[0]);
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(1);
  await press(findNative(root, 'reader.quickHighlight.green')[0]);
  expect(
    (
      await mockConnection.database.execute(
        `SELECT selected_text, color FROM annotations
         WHERE kind = 'highlight' AND material_id = (
           SELECT id FROM materials WHERE title IN ('Version test', 'Version updated')
         )
         ORDER BY start_offset, end_offset`,
      )
    ).rows,
  ).toEqual([
    { selected_text: 'Alpha beta', color: 'pink' },
    { selected_text: 'Alpha beta gamma.', color: 'green' },
  ]);

  await press(findNative(root, 'reader.select')[0]);
  await press(findNative(root, 'reader.annotation.mode.whole')[0]);
  expect(
    findNative(root, 'reader.annotation.selectedText')[0].props.children,
  ).toBe('Alpha beta gamma.');
  await press(findNative(root, 'reader.annotation.mode.whole')[0]);
  expect(findNative(root, 'reader.annotation.selectedText')).toHaveLength(0);
  await press(findNative(root, 'reader.annotation.word.11')[0]);
  await press(findNative(root, 'reader.annotation.word.6')[0]);
  await enter(root, 'reader.annotation.note', 'phrase note');
  await press(findNative(root, 'reader.annotation.save')[0]);
  expect(
    (
      await mockConnection.database.execute(
        "SELECT start_offset, end_offset, selected_text FROM annotations WHERE kind = 'note' AND note = 'phrase note'",
      )
    ).rows,
  ).toEqual([{ start_offset: 6, end_offset: 16, selected_text: 'beta gamma' }]);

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

  await press(findNative(root, 'reader.controls.toggle')[0]);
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
  await press(findNative(root, 'reader.sentenceTools.open')[0]);
  expect(findNative(root, 'reader.annotation.open')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        `SELECT selected_text, color FROM annotations
         WHERE kind = 'highlight' AND material_id = (
           SELECT id FROM materials WHERE title IN ('Version test', 'Version updated')
         )
         ORDER BY start_offset, end_offset`,
      )
    ).rows,
  ).toEqual([
    { selected_text: 'Alpha beta', color: 'pink' },
    { selected_text: 'Alpha beta gamma.', color: 'green' },
  ]);
  await press(findNative(root, 'reader.header.back')[0]);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === 'Version updated',
    ).length,
  ).toBeGreaterThan(0);
});
