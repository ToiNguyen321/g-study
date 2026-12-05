import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();

jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterAll(() => mockConnection.close());

test('Reader saves checked word notes to Vocabulary, edits existing words, and respects opt-out', async () => {
  const root = await render(<App />);
  async function click(id: string) {
    await press(findNative(root, id)[0]);
  }
  async function enter(id: string, text: string) {
    const input = root
      .findAllByType(TextInput)
      .find(item => item.props.testID === id);
    expect(input).toBeDefined();
    await act(async () => input?.props.onChangeText(text));
  }

  const library = findByRole(root, 'tab').find(
    tab => tab.props.accessibilityLabel === translate('library.title'),
  );
  expect(library).toBeDefined();
  await press(library!);
  await click('library.button.add');
  await enter('library.editor.input.title', 'Word notes');
  await enter('library.editor.input.source', 'Echo echo quiet.');
  await click('library.editor.save');
  await click('library.preview.read');

  expect(findNative(root, 'reader.select')[0].props.accessibilityLabel).toBe(
    translate('reader.annotation.noteWord'),
  );
  await click('reader.select');
  await click('reader.annotation.word.5');
  const checkbox = 'reader.annotation.saveWordNote';
  expect(findNative(root, checkbox)[0].props.accessibilityState.checked).toBe(
    true,
  );
  await enter('reader.annotation.note', 'First note');
  await click('reader.annotation.save');

  await click('reader.sentenceTools.open');
  await click('reader.annotation.create');
  function noteValue() {
    return root
      .findAllByType(TextInput)
      .find(item => item.props.testID === 'reader.annotation.note')?.props
      .value;
  }
  await click('reader.annotation.word.0');
  expect(noteValue()).toBe('');
  await click('reader.annotation.word.0');
  expect(findNative(root, 'reader.annotation.selectedText')).toHaveLength(0);
  expect(
    findNative(root, 'reader.annotation.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  await click('reader.annotation.word.5');
  expect(noteValue()).toBe('First note');
  await enter('reader.annotation.note', 'Edited in Reader');
  await click('reader.annotation.word.5');
  await click('reader.annotation.word.0');
  expect(noteValue()).toBe('');
  await click('reader.annotation.word.0');
  await click('reader.annotation.word.5');
  expect(noteValue()).toBe('Edited in Reader');
  await click('reader.annotation.save');
  expect(
    (
      await mockConnection.database.execute(
        'SELECT note FROM annotations WHERE start_offset = 5 AND deleted_at IS NULL',
      )
    ).rows,
  ).toEqual([{ note: 'Edited in Reader' }]);
  const query = `SELECT word.normalized_form, word.personal_note, occurrence.start_offset
    FROM vocabulary word JOIN vocabulary_occurrences occurrence ON occurrence.vocabulary_id = word.id
    WHERE word.deleted_at IS NULL AND occurrence.deleted_at IS NULL`;
  expect((await mockConnection.database.execute(query)).rows).toEqual([
    {
      normalized_form: 'echo',
      personal_note: 'Edited in Reader',
      start_offset: 5,
    },
  ]);

  await click('reader.sentenceTools.open');
  await click('reader.vocabulary.editNote');
  await enter('vocabulary.editor.note', 'Edited in Vocabulary');
  await click('vocabulary.editor.save');

  await click('reader.select');
  await click('reader.annotation.word.10');
  await click(checkbox);
  expect(findNative(root, checkbox)[0].props.accessibilityState.checked).toBe(
    false,
  );
  await enter('reader.annotation.note', 'Reader only');
  await click('reader.annotation.save');

  expect((await mockConnection.database.execute(query)).rows).toEqual([
    {
      normalized_form: 'echo',
      personal_note: 'Edited in Vocabulary',
      start_offset: 5,
    },
  ]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT note FROM annotations WHERE start_offset = 10',
      )
    ).rows,
  ).toEqual([{ note: 'Reader only' }]);

  await click('reader.select');
  await click('reader.annotation.word.0');
  await enter('reader.annotation.note', 'Nghĩa của từ đầu');
  await click('reader.annotation.save');
  await click('reader.select');
  await click('reader.annotation.word.5');
  expect(noteValue()).toBe('Edited in Reader');
  await enter('reader.annotation.note', 'Nghĩa của từ sau');
  await click('reader.annotation.save');
  expect(
    (
      await mockConnection.database.execute(
        `SELECT occurrence.start_offset, sense.meaning
         FROM vocabulary_occurrences occurrence
         JOIN vocabulary_senses sense ON sense.id = occurrence.sense_id
         WHERE occurrence.deleted_at IS NULL
         ORDER BY occurrence.start_offset`,
      )
    ).rows,
  ).toEqual([
    { start_offset: 0, meaning: 'Nghĩa của từ đầu' },
    { start_offset: 5, meaning: 'Nghĩa của từ sau' },
  ]);

  await click('reader.controls.toggle');
  await click('reader.study.flashcards');
  expect(
    findNative(root, 'review.start')[0].props.accessibilityState.disabled,
  ).toBe(false);
  await click('review.reader.words');
  expect(findNative(root, 'review.reader.word')).toHaveLength(2);
  await click('review.reader.word');
  await click('vocabulary.detail.addSense');
  await enter('vocabulary.editor.meaning', 'tiếng vang');
  await click('vocabulary.editor.save');
  await click('vocabulary.detail.header.back');
  expect(
    findNative(root, 'review.start')[0].props.accessibilityState.disabled,
  ).toBe(false);
  await click('review.start');
  expect(findNative(root, 'review.card.term')[0].props.children).toBe('echo');
});
