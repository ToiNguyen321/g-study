import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  findByRole,
  press,
  render,
} from '../../../../../test-utils/render';
const mockConnection = openTestDatabase();
let mockFail = false;
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => ({
    ...mockConnection.database,
    execute: async (
      sql: string,
      p?: Parameters<typeof mockConnection.database.execute>[1],
    ) => {
      if (mockFail && sql.includes('ORDER BY updated_at DESC'))
        throw new Error('Transient list read failure');
      return mockConnection.database.execute(sql, p);
    },
  }),
}));
afterAll(() => mockConnection.close());
test('loaded list remains usable during read errors, retry recovers and saved rows remain unchanged', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  const initialized = await localApp.initialize();
  if (initialized.kind === 'left') throw initialized.error;
  const scope = {
    ownerId: initialized.value.profile.id,
    languageProfileId: initialized.value.languageProfile.id,
  };
  const saved = await localApp
    .library(scope)
    .save(
      {
        title: 'Cached QA reading',
        sourceText: 'Keep this reading.',
        tags: [],
      },
      null,
    );
  if (saved.kind === 'left') throw saved.error;
  const tab = (key: 'library.title' | 'home.title') =>
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate(key),
    )!;
  await press(tab('library.title'));
  expect(findNative(root, 'library.error')).toHaveLength(0);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' && n.props.children === 'Cached QA reading',
    ).length,
  ).toBeGreaterThan(0);
  await press(tab('home.title'));
  mockFail = true;
  await press(tab('library.title'));
  expect(findNative(root, 'library.error')).toHaveLength(1);
  expect(findNative(root, 'library.empty')).toHaveLength(0);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' && n.props.children === 'Cached QA reading',
    ).length,
  ).toBeGreaterThan(0);
  mockFail = false;
  await press(findNative(root, 'library.button.retry')[0]);
  expect(findNative(root, 'library.error')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT source_text FROM materials WHERE id=?',
        [saved.value.id],
      )
    ).rows[0].source_text,
  ).toBe('Keep this reading.');
});
