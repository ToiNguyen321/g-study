import { localApp } from '@/di/local-app';
import { AppState, TextInput } from 'react-native';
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
afterAll(() => mockConnection.close());
async function settle() {
  await act(async () => {
    await new Promise(resolve => setTimeout(resolve, 30));
  });
}
test('Library discovery opens bundled lesson offline, saves a real source word with IPA/examples and uses the original Reader', async () => {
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
  expect(findByRole(root, 'button').map(b => b.props.testID)).toContain(
    'learning.lesson.a1-01',
  );
  // The reading list is immediately reachable; the ten decks are disclosed only on request.
  const firstDeck = (await localApp.learningCatalog()).decks[0];
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(0);
  await press(findNative(root, 'learning.catalog.decks.toggle')[0]);
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(1);
  await press(findNative(root, 'learning.catalog.decks.toggle')[0]);
  expect(findNative(root, `learning.deck.${firstDeck.id}`)).toHaveLength(0);
  await press(findNative(root, 'learning.lesson.a1-01')[0]);
  await press(findNative(root, 'learning.startLesson')[0]);
  expect(findNative(root, 'reader.screen.root')).toHaveLength(1);
  await press(findNative(root, 'learning.word.save.0')[0]);
  const phonetic = root
    .findAllByType(TextInput)
    .find(n => n.props.value === '/əˈpɑrtmənt/');
  expect(phonetic).toBeDefined();
  const save = findByRole(root, 'button').find(
    n => n.props.accessibilityLabel === translate('common.save'),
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
  ).toBe(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS n FROM review_cards',
      )
    ).rows[0].n,
  ).toBe(1);
});
