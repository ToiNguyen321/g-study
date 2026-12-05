import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());

test('sets up a profile without requiring a download', async () => {
  const root = await render(<App />);
  await press(findNative(root, 'home.settings')[0]);
  await press(findNative(root, 'settings.learningSetup')[0]);
  await press(findNative(root, 'setup.skip')[0]);
  await press(findNative(root, 'setup.goal.work')[0]);
  await press(findNative(root, 'setup.level.intermediate')[0]);
  await press(findNative(root, 'setup.resources')[0]);
  await press(findNative(root, 'setup.start')[0]);
  const { rows } = await mockConnection.database.execute(
    'SELECT learning_goals, learning_level FROM language_profiles',
  );
  expect(rows[0]).toMatchObject({
    learning_goals: '["work"]',
    learning_level: 'intermediate',
  });
  const settings = await mockConnection.database.execute(
    'SELECT onboarding_draft, onboarding_completed FROM app_settings',
  );
  expect(settings.rows[0]).toMatchObject({
    onboarding_draft: null,
    onboarding_completed: 1,
  });
});
