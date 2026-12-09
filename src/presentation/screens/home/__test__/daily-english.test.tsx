import fs from 'node:fs';
import path from 'node:path';
import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';
import { remoteFixture } from '../../../../../test-utils/remote-update-fixtures';
import descriptor from '../../../../../test-utils/fixtures/remote-updates/daily-descriptor.json';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
const raw = fs.readFileSync(
  path.join(
    __dirname,
    '../../../../../test-utils/fixtures/remote-updates/daily-content.json',
  ),
  'utf8',
);
const mockConnection = openTestDatabase();
const mockNetwork = jest.fn<
  ReturnType<RemoteTransport>,
  Parameters<RemoteTransport>
>();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
jest.mock('@/infrastructure/storage/learning-download', () => ({
  downloadLearningText: (...args: Parameters<RemoteTransport>) =>
    mockNetwork(...args),
}));
afterAll(() => mockConnection.close());
afterEach(() => jest.useRealTimers());
test('Home is usable while metadata stalls; automatic sentence download keeps today, midnight selects offline without study changes', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(new Date(2026, 11, 9, 23, 59, 59));
  AppState.currentState = 'active';
  let finish!: (value: string) => void;
  mockNetwork.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  mockNetwork.mockImplementation(async url =>
    url.includes('daily-content/')
      ? raw
      : url.endsWith('catalog.json')
      ? remoteFixture('catalog')
      : JSON.stringify({
          ...JSON.parse(remoteFixture('manifest')),
          dailyContent: descriptor,
        }),
  );
  // A legacy hidden-translation preference must not hide the bilingual Home design.
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  await localApp.dailyEnglish().setPreferences(
    {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    },
    { showTranslation: false, enabled: false },
  );
  const root = await render(<App />);
  await skipOnboarding(root);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  expect(findNative(root, 'dailyEnglish.card')).toHaveLength(1);
  const first = findNative(root, 'dailyEnglish.text')[0].props.children;
  await press(findNative(root, 'navigation.tab.settings')[0]);
  expect(findNative(root, 'settings.dailyEnglish')).toHaveLength(0);
  await press(findNative(root, 'navigation.tab.home')[0]);

  expect(findNative(root, 'dailyEnglish.translation')).toHaveLength(1);
  expect(findNative(root, 'dailyEnglish.meaning')).toHaveLength(0);
  expect(findNative(root, 'dailyEnglish.menu')).toHaveLength(0);
  expect(findNative(root, 'dailyEnglish.save')).toHaveLength(0);
  await act(async () => {
    finish(
      JSON.stringify({
        ...JSON.parse(remoteFixture('manifest')),
        dailyContent: descriptor,
      }),
    );
    await localApp.remoteUpdates().refresh();
    await new Promise(resolve => setImmediate(resolve));
  });
  expect(
    mockNetwork.mock.calls.some(([url]) => url.includes('daily-content/')),
  ).toBe(true);
  expect(
    mockNetwork.mock.calls.some(
      ([url]) => url.includes('/lessons/') || url.includes('/decks/'),
    ),
  ).toBe(false);
  expect(findNative(root, 'dailyEnglish.text')[0].props.children).toBe(first);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1001);
  });
  expect(findNative(root, 'dailyEnglish.text')[0].props.children).not.toBe(
    first,
  );
  const rows = await mockConnection.database.execute(
    'SELECT local_date FROM daily_english_snapshots ORDER BY local_date',
  );
  expect(rows.rows.map(i => i.local_date)).toEqual([
    '2026-12-09',
    '2026-12-10',
  ]);
  expect(findNative(root, 'dailyEnglish.translation')).toHaveLength(1);
  for (const table of [
    'materials',
    'vocabulary',
    'review_cards',
    'review_logs',
    'study_segments',
  ])
    expect(
      (await mockConnection.database.execute(`SELECT COUNT(*) n FROM ${table}`))
        .rows[0].n,
    ).toBe(0);
});
