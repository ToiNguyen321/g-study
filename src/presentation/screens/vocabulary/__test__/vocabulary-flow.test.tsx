import { TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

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
  const onboardingSkip = findNative(root, 'onboarding.skip')[0];
  if (onboardingSkip) await press(onboardingSkip);
  await openTab(root, 'vocabulary.title');
  await tap(root, 'vocabulary.add');
  await tap(root, 'vocabulary.editor.type.idiom');
  expect(
    findNative(root, 'vocabulary.editor.type.idiom')[0].props
      .accessibilityLabel,
  ).toBe(translate('vocabulary.type.idiom'));
  expect(
    findNative(root, 'vocabulary.editor.type.idiom')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await tap(root, 'vocabulary.editor.type.word');
  const save = () => findNative(root, 'vocabulary.editor.save')[0];
  expect(save().props.accessibilityState.disabled).toBe(true);
  await enter(root, 'vocabulary.editor.term', 'learning');
  expect(save().props.accessibilityState.disabled).toBe(true);
  await enter(root, 'vocabulary.editor.meaning', '   ');
  expect(save().props.accessibilityState.disabled).toBe(true);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT id FROM vocabulary WHERE normalized_form = ?',
        ['learning'],
      )
    ).rows,
  ).toHaveLength(0);
  await enter(root, 'vocabulary.editor.meaning', 'việc học');
  expect(save().props.accessibilityState.disabled).toBe(false);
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
  await tap(root, 'vocabulary.filters');
  await tap(root, 'vocabulary.archiveFilter');
  await tap(root, 'vocabulary.filters.apply');
  await tap(root, 'vocabulary.open');
  await tap(root, 'vocabulary.detail.archive');
  await tap(root, 'vocabulary.detail.confirmArchive');
  await tap(root, 'vocabulary.detail.header.back');
  await tap(root, 'vocabulary.filters');
  await tap(root, 'vocabulary.activeFilter');
  await tap(root, 'vocabulary.filters.apply');
  await enter(root, 'vocabulary.search', 'HỌC TẬP');
  await tap(root, 'vocabulary.filters');
  await tap(root, 'vocabulary.statusFilter');
  await tap(root, 'vocabulary.filter.familiar');
  await tap(root, 'vocabulary.filters.apply');
  expect(findNative(root, 'vocabulary.open')).toHaveLength(1);
});

test('lưu từ lặp từ Reader, hủy lần đầu, gắn nghĩa cũ và mở lại đúng câu', async () => {
  const root = await render(<App />);
  const onboardingSkip = findNative(root, 'onboarding.skip')[0];
  if (onboardingSkip) await press(onboardingSkip);
  await openTab(root, 'library.title');
  await tap(root, 'library.button.add');
  await enter(root, 'library.editor.input.title', 'Tài liệu từ vựng');
  await enter(root, 'library.editor.input.source', 'Intro. 🙂 Go go.');
  await tap(root, 'library.editor.save');
  await tap(root, 'library.preview.read');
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

test('Vocabulary exposes offline dictionary management even before a pack is available', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await openTab(root, 'vocabulary.title');
  await tap(root, 'vocabulary.add');
  expect(findNative(root, 'vocabulary.dictionary.unavailable')).toHaveLength(1);
  await tap(root, 'app.modal.dismiss');
  await tap(root, 'vocabulary.actions');
  await tap(root, 'vocabulary.dictionary.open');
  expect(findNative(root, 'dictionary.screen')).toHaveLength(1);
  expect(findNative(root, 'dictionary.install')).toHaveLength(0);
});

test('choosing a dictionary meaning fills the vocabulary draft and saves its fields', async () => {
  const sense = {
    id: 'fixture-sense',
    meaning: 'kiên cường',
    phonetic: '/rɪˈzɪliənt/',
    partOfSpeech: 'adjective',
    example: 'She is resilient.',
    source:
      'QA dictionary · v1 · https://example.test/dictionary · https://example.test/ATTRIBUTION.md',
  };
  const lookup = jest.fn(async () => ({
    kind: 'match' as const,
    senses: [sense],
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
    const skip = findNative(root, 'onboarding.skip')[0];
    if (skip) await press(skip);
    await openTab(root, 'vocabulary.title');
    await tap(root, 'vocabulary.add');
    await enter(root, 'vocabulary.editor.term', 'resilient');
    await tap(root, 'vocabulary.dictionary.lookup');
    const visibleText = (node: ReactTestInstance) =>
      node
        .findAll(child => typeof child.type === 'string')
        .flatMap(child =>
          child.children.filter(value => typeof value === 'string'),
        )
        .join(' ');
    const editorText = visibleText(findNative(root, 'vocabulary.editor')[0]);
    expect(editorText).toContain('QA dictionary · v1');
    expect(editorText).not.toContain('https://example.test');
    expect(lookup).toHaveBeenCalledWith('resilient', expect.any(AbortSignal));
    expect(
      root
        .findAllByType(TextInput)
        .find(input => input.props.testID === 'vocabulary.editor.meaning')
        ?.props.value,
    ).toBe('');
    const choice = findByRole(root, 'button').find(
      button => button.props.accessibilityLabel === sense.meaning,
    )!;
    await press(choice);
    const value = (id: string) =>
      root.findAllByType(TextInput).find(input => input.props.testID === id)
        ?.props.value;
    expect(value('vocabulary.editor.meaning')).toBe(sense.meaning);
    expect(value('vocabulary.editor.phonetic')).toBe(sense.phonetic);
    expect(value('vocabulary.editor.partOfSpeech')).toBe(sense.partOfSpeech);
    await tap(root, 'vocabulary.editor.save');
    const saved = await mockConnection.database.execute(
      'SELECT surface_form, phonetic, part_of_speech FROM vocabulary WHERE surface_form = ?',
      ['resilient'],
    );
    expect(saved.rows[0]).toMatchObject({
      surface_form: 'resilient',
      phonetic: sense.phonetic,
      part_of_speech: sense.partOfSpeech,
    });
    const meaning = await mockConnection.database.execute(
      'SELECT meaning, example, source_attribution FROM vocabulary_senses WHERE meaning = ?',
      [sense.meaning],
    );
    expect(meaning.rows[0]).toMatchObject({
      meaning: sense.meaning,
      example: sense.example,
      source_attribution: sense.source,
    });
    await enter(root, 'vocabulary.search', 'resilient');
    await tap(root, 'vocabulary.open');
    const detailText = visibleText(findNative(root, 'vocabulary.detail')[0]);
    expect(detailText).toContain('QA dictionary · v1');
    expect(detailText).not.toContain('https://example.test');
  } finally {
    manager.mockRestore();
  }
});

test('Settings shows the offline dictionary entry with no published pack', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await openTab(root, 'home.title');
  await tap(root, 'navigation.tab.settings');
  await tap(root, 'settings.dictionary.offline');
  expect(findNative(root, 'dictionary.screen')).toHaveLength(1);
  expect(findNative(root, 'dictionary.install')).toHaveLength(0);
});
