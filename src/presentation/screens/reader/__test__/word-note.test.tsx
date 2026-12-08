import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { localApp } from '@/di/local-app';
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
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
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

  expect(findNative(root, 'learning.reader.suggestions')).toHaveLength(0);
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
  await click('reader.annotation.word.10');
  await click('reader.annotation.word.0');
  expect(findNative(root, checkbox)[0].props.accessibilityState.checked).toBe(
    true,
  );
  expect(noteValue()).toBe('');
  await click('reader.annotation.word.0');
  await click('reader.annotation.word.10');
  expect(findNative(root, checkbox)[0].props.accessibilityState.checked).toBe(
    false,
  );
  expect(noteValue()).toBe('Reader only');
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

test('offline dictionary suggestions preserve manual notes and apply only to the selected occurrence', async () => {
  const sense = {
    id: 'qa-hello',
    meaning: 'xin chào',
    example: 'Hello hello.',
    phonetic: '/həˈləʊ/',
    partOfSpeech: 'interjection',
    source: 'QA dictionary · https://example.test/ATTRIBUTION.md',
  };
  const lookup = jest.fn(async () => ({
    kind: 'match' as const,
    senses: [
      {
        ...sense,
        id: 'qa-unrelated',
        meaning: 'nghĩa khác',
        example: 'The clock stopped.',
      },
      sense,
    ],
  }));
  const manager = jest.spyOn(localApp, 'offlineDictionary').mockResolvedValue({
    basic: null,
    activePack: () => 'basic',
    descriptors: [],
    installed: async () => null,
    isReady: async () => true,
    lookup: async () => ({ lookup, batchLookup: async () => [] }),
    install: async () => ({ kind: 'unavailable' as const }),
    remove: async () => {},
  });
  try {
    const root = await render(<App />);
    const click = async (id: string) => press(findNative(root, id)[0]);
    const enter = async (id: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === id);
      expect(input).toBeDefined();
      await act(async () => input!.props.onChangeText(value));
    };
    const note = () =>
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'reader.annotation.note')?.props
        .value;
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    const library = findByRole(root, 'tab').find(
      tab => tab.props.accessibilityLabel === translate('library.title'),
    );
    await press(library!);
    await click('library.button.add');
    await enter('library.editor.input.title', 'Dictionary note QA');
    await enter('library.editor.input.source', 'Hello hello.');
    await click('library.editor.save');
    await click('library.preview.read');
    await click('reader.select');
    await click('reader.annotation.word.0');
    await enter('reader.annotation.note', 'Ghi chú của tôi');
    expect(lookup).not.toHaveBeenCalled();
    await click('reader.annotation.dictionary.lookup');
    expect(lookup).toHaveBeenCalledWith('Hello', expect.any(AbortSignal));
    expect(note()).toBe('Ghi chú của tôi');
    await click('reader.annotation.dictionary.context');
    expect(
      findNative(root, 'reader.annotation.dictionary.contextNotice'),
    ).toHaveLength(1);
    const meanings = findByRole(root, 'button').filter(button =>
      [sense.meaning, 'nghĩa khác'].includes(button.props.accessibilityLabel),
    );
    expect(meanings.map(button => button.props.accessibilityLabel)).toEqual([
      sense.meaning,
      'nghĩa khác',
    ]);
    expect(note()).toBe('Ghi chú của tôi');
    // T28 uses the actual Reader version/segment before resolving candidates.
    // Preview is read-only and applying remains explicit next to the meaning.
    await click('reader.annotation.contextMeaning.explain');
    expect(
      findNative(root, 'reader.annotation.contextMeaning.choose.qa-hello'),
    ).toHaveLength(1);
    expect(note()).toBe('Ghi chú của tôi');
    // Equal text at another range must hide the old choices and keep its own draft.
    await click('reader.annotation.word.0');
    await click('reader.annotation.word.6');
    expect(note()).toBe('');
    expect(
      findNative(root, 'reader.annotation.contextMeaning.choose.qa-hello'),
    ).toHaveLength(0);
    expect(
      findByRole(root, 'button').filter(
        button => button.props.accessibilityLabel === sense.meaning,
      ),
    ).toHaveLength(0);
    await click('reader.annotation.word.6');
    await click('reader.annotation.word.0');
    expect(note()).toBe('Ghi chú của tôi');
    await click('reader.annotation.dictionary.lookup');
    const choose = async () => {
      const button = findByRole(root, 'button').find(
        item => item.props.accessibilityLabel === sense.meaning,
      );
      expect(button).toBeDefined();
      await press(button!);
    };
    await choose();
    expect(note()).toBe('Ghi chú của tôi\nxin chào');
    await click('reader.annotation.dictionary.lookup');
    await choose();
    expect(note()).toBe('Ghi chú của tôi\nxin chào');
    expect(
      (
        await mockConnection.database.execute(
          'SELECT a.id FROM annotations a JOIN materials m ON m.id=a.material_id WHERE m.title=?',
          ['Dictionary note QA'],
        )
      ).rows,
    ).toHaveLength(0);
    await click('reader.annotation.save');
    const saved = await mockConnection.database.execute(
      'SELECT a.start_offset,a.note FROM annotations a JOIN materials m ON m.id=a.material_id WHERE m.title=? AND a.deleted_at IS NULL',
      ['Dictionary note QA'],
    );
    expect(saved.rows).toEqual([
      { start_offset: 0, note: 'Ghi chú của tôi\nxin chào' },
    ]);
  } finally {
    manager.mockRestore();
  }
});

test('Reader contextual candidates fill the Vocabulary draft only after choice and save the exact occurrence', async () => {
  const river = {
    id: 'bank-river',
    meaning: 'bờ sông',
    example: 'I sat on the bank.',
    source: 'QA dictionary',
  };
  const lookup = jest.fn(async () => ({
    kind: 'match' as const,
    senses: [
      {
        id: 'bank-money',
        meaning: 'ngân hàng',
        example: 'A financial institution.',
        source: 'QA dictionary',
      },
      river,
    ],
  }));
  const manager = jest.spyOn(localApp, 'offlineDictionary').mockResolvedValue({
    basic: null,
    activePack: () => 'basic',
    descriptors: [],
    installed: async () => null,
    isReady: async () => true,
    lookup: async () => ({ lookup, batchLookup: async () => [] }),
    install: async () => ({ kind: 'unavailable' as const }),
    remove: async () => {},
  });
  try {
    const root = await render(<App />);
    const click = async (id: string) => press(findNative(root, id)[0]);
    const enter = async (id: string, value: string) => {
      const input = root
        .findAllByType(TextInput)
        .find(node => node.props.testID === id);
      expect(input).toBeDefined();
      await act(async () => input!.props.onChangeText(value));
    };
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    await press(
      findByRole(root, 'tab').find(
        tab => tab.props.accessibilityLabel === translate('library.title'),
      )!,
    );
    await click('library.button.add');
    await enter('library.editor.input.title', 'Contextual Vocabulary QA');
    await enter('library.editor.input.source', 'I sat on the bank.');
    await click('library.editor.save');
    await click('library.preview.read');
    await click('reader.select');
    await click('reader.annotation.word.13');
    await click('reader.annotation.vocabulary');
    await click('vocabulary.dictionary.context');
    const meaning = () =>
      root
        .findAllByType(TextInput)
        .find(node => node.props.testID === 'vocabulary.editor.meaning')!.props
        .value;
    expect(meaning()).toBe('');
    expect(
      findNative(root, 'vocabulary.dictionary.contextNotice'),
    ).toHaveLength(1);
    await press(
      findByRole(root, 'button').find(
        button => button.props.accessibilityLabel === river.meaning,
      )!,
    );
    expect(meaning()).toBe(river.meaning);
    expect(
      (
        await mockConnection.database.execute(
          "SELECT count(*) AS n FROM vocabulary_occurrences o JOIN materials m ON m.id=o.material_id WHERE m.title='Contextual Vocabulary QA'",
        )
      ).rows[0].n,
    ).toBe(0);
    await click('vocabulary.editor.save');
    const saved = await mockConnection.database.execute(
      'SELECT o.start_offset,s.meaning,s.source_attribution FROM vocabulary_occurrences o JOIN vocabulary_senses s ON s.id=o.sense_id JOIN materials m ON m.id=o.material_id WHERE m.title=?',
      ['Contextual Vocabulary QA'],
    );
    expect(saved.rows).toEqual([
      {
        start_offset: 13,
        meaning: river.meaning,
        source_attribution: river.source,
      },
    ]);
  } finally {
    manager.mockRestore();
  }
});

test('reselecting a highlight edits the same annotation and discard confirmation preserves the draft', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const click = async (id: string) => press(findNative(root, id)[0]);
  const input = (id: string) =>
    root.findAllByType(TextInput).find(node => node.props.testID === id)!;
  const enter = async (id: string, value: string) => {
    await act(async () => input(id).props.onChangeText(value));
  };

  await click('navigation.tab.library');
  await click('library.button.add');
  await enter('library.editor.input.title', 'Annotation update QA');
  await enter('library.editor.input.source', 'Bright light shines.');
  await click('library.editor.save');
  await click('library.preview.read');
  await click('reader.select');
  await click('reader.annotation.word.0');
  await click('reader.annotation.color.blue');
  const readMarks = async () =>
    (
      await mockConnection.database.execute(
        `SELECT a.id, a.kind, a.note, a.color FROM annotations a
       JOIN materials m ON m.id = a.material_id
       WHERE m.title = ? AND a.deleted_at IS NULL`,
        ['Annotation update QA'],
      )
    ).rows;
  const save = 'reader.annotation.save';
  expect(findNative(root, save)[0].props.accessibilityState.disabled).toBe(
    true,
  );
  await click('reader.annotation.highlight');
  const [highlight] = await readMarks();
  expect(highlight).toMatchObject({ kind: 'highlight', color: 'blue' });

  await click('reader.select');
  await click('reader.annotation.word.0');
  expect(
    findNative(root, 'reader.annotation.color.blue')[0].props.accessibilityState
      .checked,
  ).toBe(true);
  expect(findNative(root, save)[0].props.accessibilityState.disabled).toBe(
    true,
  );
  await enter('reader.annotation.note', 'Lights and shadows');
  expect(findNative(root, 'reader.annotation.highlight')).toHaveLength(0);

  await click('reader.annotation.vocabulary');
  const footer = findNative(root, 'reader.annotation.sheet.footer')[0];
  expect(findNative(footer, 'reader.annotation.confirm')).toHaveLength(1);
  expect(await readMarks()).toEqual([highlight]);
  await click('reader.annotation.continue');
  expect(input('reader.annotation.note').props.value).toBe(
    'Lights and shadows',
  );
  expect(findNative(footer, save)).toHaveLength(1);
  await click(save);
  expect(await readMarks()).toEqual([
    {
      id: highlight.id,
      kind: 'note',
      note: 'Lights and shadows',
      color: 'blue',
    },
  ]);
});
