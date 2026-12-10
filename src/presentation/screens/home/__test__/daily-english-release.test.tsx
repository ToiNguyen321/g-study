import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/infrastructure/storage/learning-download', () => ({
  downloadLearningText: async () => {
    throw new Error('offline');
  },
}));
// Exercise the offline fallback with the content switch explicitly disabled.
// Product builds now enable it equally; fallback behavior must still be safe.
// Daily selection, persistence, the screen and navigation all run their real logic.
jest.mock('@/presentation/features/remote-updates/use-updates', () => ({
  ...jest.requireActual('@/presentation/features/remote-updates/use-updates'),
  remoteUpdatesEnabled: false,
}));
afterAll(() => mockConnection.close());
afterEach(() => jest.useRealTimers());

test('Home shows the bilingual daily sentence with the content switch disabled, keeps it through navigation and changes it after midnight offline', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(new Date(2026, 11, 9, 23, 59, 59));
  const root = await render(<App />);
  await skipOnboarding(root);
  expect(findNative(root, 'dailyEnglish.card')).toHaveLength(1);
  expect(findNative(root, 'dailyEnglish.translation')).toHaveLength(1);
  const first = findNative(root, 'dailyEnglish.text')[0].props.children;
  expect(typeof first).toBe('string');
  expect(first.length).toBeGreaterThan(0);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'navigation.tab.home')[0]);
  expect(findNative(root, 'dailyEnglish.text')[0].props.children).toBe(first);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1001);
  });
  expect(findNative(root, 'dailyEnglish.text')[0].props.children).not.toBe(
    first,
  );
  expect(
    (
      await mockConnection.database.execute(
        'SELECT local_date FROM daily_english_snapshots ORDER BY local_date',
      )
    ).rows.map(row => row.local_date),
  ).toEqual(['2026-12-09', '2026-12-10']);
});
