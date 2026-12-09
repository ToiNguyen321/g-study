import { localApp } from '@/di/local-app';
import { AppState, Modal, Text, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  findByRole,
  press,
  render,
} from '../../../../../test-utils/render';
import { translate } from '@/locales/i18n';
const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(async () => {
  // React Native's frame callbacks must finish before Jest tears down the app environment.
  await settle();
  mockConnection.close();
});
async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 30));
  });
}
test('Library discovery opens Reader and saves suggested words without annotating the reading', async () => {
  Object.defineProperty(AppState, 'currentState', {
    configurable: true,
    writable: true,
    value: 'active',
  });
  await expect(localApp.learningCatalog()).resolves.toHaveProperty('lessons');
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate('library.title'),
    )!,
  );
  await press(findNative(root, 'library.discover')[0]);
  await settle();
  await press(findNative(root, 'catalog.folder.level.A1')[0]);
  expect(findByRole(root, 'button').map(b => b.props.testID)).toContain(
    'learning.lesson.a1-01',
  );
  const search = () =>
    root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'learning.catalog.search')!;
  const query = 'no matching catalog reading';
  jest.useFakeTimers();
  await act(async () => search().props.onChangeText(query));
  await act(async () => {
    jest.advanceTimersByTime(300);
  });
  jest.useRealTimers();
  expect(search().props.value).toBe(query);
  expect(findNative(root, 'learning.catalog.empty')).toHaveLength(1);
  const [reset] = findNative(root, 'learning.reset');
  await press(reset);
  expect(search().props.value).toBe('');
  expect(findNative(root, 'learning.lesson.a1-01')).toHaveLength(1);

  // Native Back returns through topics to the level directory before switching kind.
  await press(findNative(root, 'catalog.items.header.back')[0]);
  const firstDeck = (await localApp.learningCatalog()).decks[0];
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(0);
  await press(findNative(root, 'learning.kind.deck')[0]);
  await press(findNative(root, `catalog.folder.level.${firstDeck.level}`)[0]);
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(1);
  await press(findNative(root, 'catalog.items.header.back')[0]);
  await press(findNative(root, 'learning.kind.lesson')[0]);
  await press(findNative(root, 'catalog.folder.level.A1')[0]);
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(0);
  await press(findNative(root, 'learning.lesson.a1-01')[0]);
  const detailText = root
    .findAllByType(Text)
    .flatMap(node => node.props.children)
    .join('\n');
  expect(detailText).toContain(translate('learning.sourceDescription'));
  expect(detailText).not.toMatch(/bản nháp|original draft|T21|pending-owner/i);
  await press(findNative(root, 'learning.startLesson')[0]);
  expect(findNative(root, 'reader.screen.root')).toHaveLength(1);

  await press(findNative(root, 'reader.sentence.1')[0]);
  expect(findNative(root, 'learning.word.save.0')).toHaveLength(0);
  expect(findNative(root, 'learning.reader.quiz')).toHaveLength(1);
  await press(findNative(root, 'learning.reader.suggestions')[0]);
  expect(findNative(root, 'learning.reader.suggestions.sheet')).toHaveLength(1);
  expect(findNative(root, 'learning.word.details.0')).toHaveLength(0);
  await press(findNative(root, 'learning.word.expand.0')[0]);
  expect(findNative(root, 'learning.word.details.0')).toHaveLength(1);
  await act(async () => root.findByType(Modal).props.onRequestClose());
  expect(findNative(root, 'learning.reader.suggestions.sheet')).toHaveLength(0);
  expect(
    findNative(root, 'reader.sentence.1')[0].props.accessibilityState.selected,
  ).toBe(true);

  await press(findNative(root, 'learning.reader.suggestions')[0]);
  await press(findNative(root, 'learning.word.expand.0')[0]);
  await press(findNative(root, 'learning.word.save.0')[0]);
  expect(findNative(root, 'learning.reader.suggestions.sheet')).toHaveLength(0);
  expect(findNative(root, 'vocabulary.editor.suggestedSummary')).toHaveLength(
    1,
  );
  expect(
    findNative(root, 'vocabulary.editor.meaningHelp')[0].props.children,
  ).toBe(translate('vocabulary.meaningHelp'));
  expect(findNative(root, 'vocabulary.editor.personalNoteHelp')).toHaveLength(
    0,
  );
  expect(findNative(root, 'vocabulary.editor.phonetic')).toHaveLength(0);
  const meaning = root
    .findAllByType(TextInput)
    .find(n => n.props.testID === 'vocabulary.editor.meaning')!;
  expect(meaning.props.value.trim()).not.toBe('');
  await act(async () => meaning.props.onChangeText(' '));
  expect(
    findNative(root, 'vocabulary.editor.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  const catalogMeaning = (await localApp.learningCatalog()).lessons.find(
    lesson => lesson.id === 'a1-01',
  )!.words[0].meaning;
  await act(async () => meaning.props.onChangeText(catalogMeaning));
  await press(findNative(root, 'vocabulary.editor.more')[0]);
  expect(
    findNative(root, 'vocabulary.editor.personalNoteHelp')[0].props.children,
  ).toBe(translate('vocabulary.personalNoteHelp'));
  const phonetic = root
    .findAllByType(TextInput)
    .find(n => n.props.value === '/əˈpɑrtmənt/');
  expect(phonetic).toBeDefined();
  const save = findByRole(root, 'button').find(
    n => n.props.accessibilityLabel === translate('learning.saveToVocabulary'),
  );
  expect(save).toBeDefined();
  await press(save!);
  const word = (
    await mockConnection.database.execute(
      'SELECT phonetic,part_of_speech FROM vocabulary WHERE normalized_form=?',
      ['apartment'],
    )
  ).rows[0];
  expect(word.phonetic).toBe('/əˈpɑrtmənt/');
  expect(word.part_of_speech).toBe('noun');
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS n FROM vocabulary_occurrences',
      )
    ).rows[0].n,
  ).toBe(0);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS n FROM review_cards',
      )
    ).rows[0].n,
  ).toBe(1);

  await press(findNative(root, 'learning.reader.suggestions')[0]);
  await press(findNative(root, 'learning.word.expand.0')[0]);
  await press(findNative(root, 'learning.word.save.0')[0]);
  expect(
    findNative(root, 'vocabulary.editor.suggestionStatus')[0].props.children,
  ).toBe(translate('vocabulary.meaningAlreadySaved'));
  const duplicateMeaning = root
    .findAllByType(TextInput)
    .find(n => n.props.testID === 'vocabulary.editor.meaning')!;
  await act(async () => duplicateMeaning.props.onChangeText('một nghĩa khác'));
  expect(
    findNative(root, 'vocabulary.editor.save')[0].props.accessibilityLabel,
  ).toBe(translate('vocabulary.addThisMeaning'));
  await press(findNative(root, 'vocabulary.editor.save')[0]);
  const senses = await mockConnection.database.execute(
    'SELECT meaning FROM vocabulary_senses WHERE deleted_at IS NULL',
  );
  expect(senses.rows).toEqual(
    expect.arrayContaining([
      { meaning: catalogMeaning },
      { meaning: 'một nghĩa khác' },
    ]),
  );

  await press(findNative(root, 'learning.reader.suggestions')[0]);
  await press(
    findNative(root, 'learning.reader.suggestions.selectMultiple')[0],
  );
  const bulk = () =>
    findNative(root, 'learning.reader.suggestions.saveSelected')[0];
  expect(bulk().props.accessibilityState.disabled).toBe(true);
  await press(findNative(root, 'learning.reader.suggestions.selectAll')[0]);
  const suggestion = (index: number) =>
    findNative(root, `learning.word.expand.${index}`)[0];
  expect(suggestion(1).props.accessibilityState.checked).toBe(true);
  await press(suggestion(1));
  expect(suggestion(1).props.accessibilityState.checked).toBe(false);
  await press(bulk());
  expect(bulk().props.accessibilityState.disabled).toBe(true);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS n FROM vocabulary',
      )
    ).rows[0].n,
  ).toBe(
    (await localApp.learningCatalog()).lessons.find(
      lesson => lesson.id === 'a1-01',
    )!.words.length - 1,
  );
  for (const table of ['vocabulary_occurrences', 'annotations']) {
    expect(
      (
        await mockConnection.database.execute(
          `SELECT count(*) AS n FROM ${table}`,
        )
      ).rows[0].n,
    ).toBe(0);
  }
});
