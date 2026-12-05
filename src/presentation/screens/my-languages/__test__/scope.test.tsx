import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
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

test('changing profiles isolates library and vocabulary data', async () => {
  const workspace = await localApp.initialize();
  if (workspace.kind !== 'right') throw workspace.error.cause;
  const ownerId = workspace.value.profile.id;
  const firstId = workspace.value.languageProfile.id;
  await mockConnection.database.execute(
    `INSERT INTO language_profiles (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ['profile-b', ownerId, '2026-12-01', '2026-12-01', 'en', 'fr', 'en-US', 20],
  );
  for (const [id, title, word, explanation] of [
    [firstId, 'First profile story', 'firstword', 'vi'],
    ['profile-b', 'Second profile story', 'secondword', 'fr'],
  ] as const) {
    const scope = { ownerId, languageProfileId: id };
    expect(
      (
        await localApp
          .library(scope)
          .save({ title, sourceText: 'A sentence.', tags: [] }, null)
      ).kind,
    ).toBe('right');
    expect(
      (
        await localApp
          .vocabulary(scope, explanation)
          .save({
            word: { surfaceForm: word, type: 'word', personalNote: '' },
            sense: { kind: 'none' },
          })
      ).kind,
    ).toBe('right');
  }
  const root = await render(<App />);
  async function tab(key: 'home.title' | 'library.title' | 'vocabulary.title') {
    const action = findByRole(root, 'tab').find(
      node => node.props.accessibilityLabel === translate(key),
    );
    if (!action) throw new Error(`Missing tab ${key}`);
    await press(action);
  }
  const contains = (text: string) =>
    root.findAll(
      node => typeof node.type === 'string' && node.props.children === text,
    ).length > 0;
  await tab('library.title');
  expect(contains('First profile story')).toBe(true);
  expect(contains('Second profile story')).toBe(false);
  await tab('vocabulary.title');
  expect(contains('firstword')).toBe(true);
  expect(contains('secondword')).toBe(false);
  await tab('home.title');
  await press(findNative(root, 'home.profile')[0]);
  await press(findNative(root, 'profile.choose.profile-b')[0]);
  await tab('library.title');
  expect(contains('Second profile story')).toBe(true);
  expect(contains('First profile story')).toBe(false);
  await tab('vocabulary.title');
  expect(contains('secondword')).toBe(true);
  expect(contains('firstword')).toBe(false);
  expect(await localApp.initialize()).toMatchObject({
    kind: 'right',
    value: { languageProfile: { id: 'profile-b' } },
  });
});
