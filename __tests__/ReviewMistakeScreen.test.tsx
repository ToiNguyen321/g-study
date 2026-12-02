/// <reference types="node" />
import { createHash as mockCreateHash } from 'node:crypto';
import { TextInput } from 'react-native';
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
jest.mock('@/specs/NativeGStudyGemini', () => ({
  configurationId: async () => null,
  digest: async (text: string) =>
    mockCreateHash('sha256').update(text).digest('hex'),
  request: jest.fn(),
  cancel: jest.fn(),
}));

afterAll(() => mockConnection.close());

async function click(root: ReactTestInstance, id: string) {
  const [node] = findNative(root, id);
  if (!node) throw new Error(`Expected action ${id}.`);
  await press(node);
}

async function enter(root: ReactTestInstance, id: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(item => item.props.testID === id);
  if (!input) throw new Error(`Expected input ${id}.`);
  await act(async () => input.props.onChangeText(text));
}

async function openTab(
  root: ReactTestInstance,
  labelKey: Parameters<typeof translate>[0],
) {
  const tab = findByRole(root, 'tab').find(
    node => node.props.accessibilityLabel === translate(labelKey),
  );
  if (!tab) throw new Error(`Expected tab ${labelKey}.`);
  await press(tab);
}

test('S13 ôn thẻ ẩn đáp án trước reveal, ghi review log và S12/S14/S15 lưu lỗi idempotent + xử lý lỗi', async () => {
  const root = await render(<App />);

  // Empty review state first.
  await openTab(root, 'vocabulary.title');
  await click(root, 'vocabulary.review');
  expect(findNative(root, 'review.empty')).toHaveLength(1);
  await click(root, 'review.header.back');

  // Create a word with a meaning so a due card exists immediately.
  await click(root, 'vocabulary.add');
  await enter(root, 'vocabulary.editor.term', 'focus');
  await enter(root, 'vocabulary.editor.meaning', 'tập trung');
  await click(root, 'vocabulary.editor.save');

  await click(root, 'vocabulary.review');
  expect(findNative(root, 'review.card.term')[0].props.children).toBe('focus');
  // 3-column status strip renders real learning/due/mastered counts.
  expect(findNative(root, 'review.stats.learning')).toHaveLength(1);
  expect(findNative(root, 'review.stats.due')).toHaveLength(1);
  expect(findNative(root, 'review.stats.mastered')).toHaveLength(1);
  // Meaning must not appear in tree before reveal, even when Active Recall hint is toggled.
  expect(findNative(root, 'review.meaning')).toHaveLength(0);
  await click(root, 'review.hint.toggle');
  expect(findNative(root, 'review.hint.box')).toHaveLength(1);
  expect(findNative(root, 'review.meaning')).toHaveLength(0);

  // Switch to Ebbinghaus Stats & Assessment view and verify chart renders cleanly.
  await click(root, 'review.mode.stats');
  expect(findNative(root, 'review.stats.panel')).toHaveLength(1);
  expect(findNative(root, 'review.assessment.card')).toHaveLength(1);
  expect(findNative(root, 'review.ebbinghaus.chart')).toHaveLength(1);
  await click(root, 'review.mode.study');

  await click(root, 'review.reveal');
  expect(findNative(root, 'review.meaning')[0].props.children).toBe(
    'tập trung',
  );
  // Ebbinghaus interval previews appear inside rating buttons.
  const againButton = findNative(root, 'review.rating.again')[0];
  expect(againButton.props.accessibilityLabel).toContain('10');
  const goodButton = findNative(root, 'review.rating.good')[0];
  expect(goodButton.props.accessibilityLabel).toContain('1');
  // Deck switcher opens popup with All / Article / Topic tabs.
  await click(root, 'review.deck.open');
  expect(findNative(root, 'review.deck.tab.material')).toHaveLength(1);
  expect(findNative(root, 'review.deck.tab.topic')).toHaveLength(1);
  await click(root, 'review.deck.tab.all');
  expect(findNative(root, 'review.deck.option.all')).toHaveLength(1);
  await click(root, 'review.deck.option.all');
  // Flashcard flips back to front and returns to back smoothly.
  await click(root, 'review.flip');
  expect(findNative(root, 'review.meaning')).toHaveLength(0);
  // Rating 'again' re-queues card in the current Active Recall session instead of finishing immediately.
  await click(root, 'review.flip');
  await click(root, 'review.rating.again');
  expect(findNative(root, 'review.complete')).toHaveLength(0);
  expect(findNative(root, 'review.card.term')[0].props.children).toBe('focus');
  await click(root, 'review.reveal');
  await click(root, 'review.rating.good');
  expect(findNative(root, 'review.complete')).toHaveLength(1);
  expect(findNative(root, 'review.complete.count')[0].props.children).toContain(
    '1',
  );
  expect(
    (await mockConnection.database.execute('SELECT rating FROM review_logs'))
      .rows,
  ).toEqual([{ rating: 'again' }, { rating: 'good' }]);
  await click(root, 'review.finish');
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);

  // Practice dictation with a missing word, save mistake from S12, resolve/reopen in S14/S15.
  await openTab(root, 'library.title');
  await click(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Sổ lỗi');
  await enter(root, 'library.editor.input.source', 'Good morning.');
  await click(root, 'library.editor.save');
  await click(root, 'library.preview.read');
  await click(root, 'reader.practice.open');
  await click(root, 'reader.practice.listening');
  await click(root, 'listening.mode.dictation');
  await enter(root, 'listening.answer', 'good');
  await click(root, 'listening.submit');

  expect(findNative(root, 'listening.edit.save.0')).toHaveLength(1);
  await click(root, 'listening.edit.save.0');
  expect(
    findNative(root, 'listening.edit.save.0')[0].props.accessibilityState,
  ).toMatchObject({ disabled: true, selected: true });
  expect(
    (await mockConnection.database.execute('SELECT id FROM mistakes')).rows,
  ).toHaveLength(1);

  await click(root, 'practice.mistakes.open');
  expect(findNative(root, 'mistakes.screen.root')).toHaveLength(1);
  const mistakeRows = root.findAll(
    node =>
      typeof node.type === 'string' &&
      typeof node.props.testID === 'string' &&
      node.props.testID.startsWith('mistakes.item.'),
  );
  expect(mistakeRows.length).toBeGreaterThan(0);
  const mistakeId = mistakeRows[0].props.testID.replace('mistakes.item.', '');
  await press(mistakeRows[0]);

  expect(findNative(root, 'mistake.detail.root')).toHaveLength(1);
  expect(findNative(root, 'mistake.detail.reference')[0].props.children).toBe(
    'Good morning.',
  );
  expect(findNative(root, 'mistake.detail.retry')).toHaveLength(1);
  await click(root, 'mistake.detail.toggleStatus');
  expect(findNative(root, 'mistake.detail.status')[0].props.children).toBe(
    translate('mistakes.status.resolved'),
  );
  await click(root, 'mistake.detail.header.back');
  expect(findNative(root, 'mistakes.empty')).toHaveLength(1);
  await click(root, 'mistakes.status.resolved');
  expect(findNative(root, `mistakes.item.${mistakeId}`)).toHaveLength(1);
  await click(root, `mistakes.item.${mistakeId}`);
  await click(root, 'mistake.detail.viewAttempt');
  const results = findNative(root, 'listening.result.root');
  expect(results.length).toBeGreaterThanOrEqual(1);
  const currentResult = results[results.length - 1];
  expect(
    findNative(currentResult, 'listening.edit.save.0')[0].props
      .accessibilityState,
  ).toMatchObject({ disabled: true, selected: true });
  const backButtons = findNative(root, 'listening.result.header.back');
  await press(backButtons[backButtons.length - 1]);
  await click(root, 'mistake.detail.retry');
  expect(
    findNative(root, 'listening.screen.root').length,
  ).toBeGreaterThanOrEqual(1);
});
