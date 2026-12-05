import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/di/local-app', () => {
  const actual = jest.requireActual('@/di/local-app');
  return {
    ...actual,
    localApp: actual.createLocalApp(
      async () => mockConnection.database,
      () => new Date('2026-12-05T00:00:00.000Z'),
      true,
      { exists: async () => false, ensure: async () => {} },
    ),
  };
});
afterAll(() => mockConnection.close());

test('first launch requires setup and completes without downloading resources', async () => {
  const root = await render(<App />);
  expect(findNative(root, 'onboarding.setup')).toHaveLength(1);
  await press(findNative(root, 'setup.skip')[0]);
  expect(findNative(root, 'setup.resources')).toHaveLength(1);
  await press(findNative(root, 'setup.primary.en')[0]);
  expect(
    findNative(root, 'setup.resources')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await press(findNative(root, 'setup.explanation')[0]);
  await press(findNative(root, 'setup.resources')[0]);
  await press(findNative(root, 'setup.start')[0]);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT onboarding_completed FROM app_settings',
      )
    ).rows[0].onboarding_completed,
  ).toBe(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT primary_language FROM app_settings',
      )
    ).rows[0].primary_language,
  ).toBe('en');
});
