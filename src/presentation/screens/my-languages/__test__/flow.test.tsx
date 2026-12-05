import { Alert, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());

test('opens profile management, switches and retains the selected profile', async () => {
  const root = await render(<App />);
  const row = (
    await mockConnection.database.execute(
      'SELECT owner_id FROM language_profiles LIMIT 1',
    )
  ).rows[0];
  await mockConnection.database.execute(
    `INSERT INTO language_profiles (id, owner_id, created_at, updated_at, target_language, explanation_language, locale, daily_review_goal)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'second',
      row.owner_id as string,
      '2026-01-01',
      '2026-01-01',
      'en',
      'fr',
      'en-US',
      20,
    ],
  );
  await press(findNative(root, 'home.profile')[0]);
  await press(findNative(root, 'profile.manage')[0]);
  expect(findNative(root, 'profiles.screen')).toHaveLength(1);
  await press(findNative(root, 'profile.edit.second')[0]);
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === 'profile.goal');
  expect(input).toBeDefined();
  await act(async () => input?.props.onChangeText('35'));
  await press(findNative(root, 'profile.save')[0]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT daily_review_goal FROM language_profiles WHERE id = ?',
        ['second'],
      )
    ).rows[0].daily_review_goal,
  ).toBe(35);
  const alert = jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons) =>
      buttons?.[1].onPress?.(),
    );
  await act(async () => {
    await press(findNative(root, 'profile.switch.second')[0]);
  });
  expect(
    (
      await mockConnection.database.execute(
        'SELECT active_language_profile_id FROM app_settings',
      )
    ).rows[0].active_language_profile_id,
  ).toBe('second');
  expect(findNative(root, 'home.profile')).toHaveLength(1);
  alert.mockRestore();
});

test('interface language changes live without changing the learning profile', async () => {
  const root = await render(<App />);
  const before = (
    await mockConnection.database.execute(
      'SELECT active_language_profile_id FROM app_settings',
    )
  ).rows[0].active_language_profile_id;
  await press(findNative(root, 'home.settings')[0]);
  await press(findNative(root, 'settings.uiLocale.en')[0]);
  const settings = (
    await mockConnection.database.execute(
      'SELECT ui_locale, active_language_profile_id FROM app_settings',
    )
  ).rows[0];
  expect(settings).toMatchObject({
    ui_locale: 'en',
    active_language_profile_id: before,
  });
  await press(findNative(root, 'settings.uiLocale.vi')[0]);
});
