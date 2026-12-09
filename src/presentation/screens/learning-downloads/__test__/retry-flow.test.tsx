import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { learningPackFixture } from '../../../../../test-utils/learning-pack-fixture';
import {
  render,
  press,
  findNative,
  skipOnboarding,
} from '../../../../../test-utils/render';
const mockConnection = openTestDatabase(),
  f = learningPackFixture();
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
jest.mock('@/infrastructure/storage/learning-files', () => ({
  learningFreeBytes: async () => 1e9,
}));
afterAll(() => mockConnection.close());
test('failed batch has one footer retry, no fresh Start or fake progress; retry finishes without cards or a permanent success banner', async () => {
  AppState.currentState = 'active';
  let fail = true;
  mockNetwork.mockImplementation(async url => {
    if (url.endsWith('manifest.json')) return JSON.stringify(f.manifest);
    if (url.endsWith('catalog.json')) return f.catalogRaw;
    if (fail) throw Object.assign(new Error('offline'), { code: 'network' });
    return f.records.find(item => url.includes(item.id))!.raw;
  });
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  await localApp
    .placement({
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    })
    .selectLevel('C1');
  const root = await render(<App />);
  await skipOnboarding(root);
  await act(async () => {
    await localApp.remoteUpdates().refresh(true);
  });
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.learning.content')[0]);
  await press(findNative(root, 'downloads.start')[0]);
  await press(findNative(root, 'downloads.confirm')[0]);
  expect(localApp.learningDownloads().getSnapshot().job?.state).toBe('partial');
  expect(findNative(root, 'downloads.start')).toHaveLength(0);
  expect(findNative(root, 'downloads.resume')).toHaveLength(1);
  expect(findNative(root, 'downloads.cancel')).toHaveLength(1);
  expect(findNative(root, 'downloads.progress.bar')).toHaveLength(0);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.children === translate('downloads.networkError'),
    ).length,
  ).toBeGreaterThan(0);
  expect(findNative(root, 'downloads.cancel')[0].props.accessibilityLabel).toBe(
    translate('common.dismiss'),
  );
  await press(findNative(root, 'downloads.header.back')[0]);
  await press(findNative(root, 'navigation.tab.library')[0]);
  await press(findNative(root, 'library.discover')[0]);
  await press(findNative(root, 'catalog.folder.level.C1')[0]);
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  expect(findNative(root, 'downloads.manage')).toHaveLength(0);
  expect(findNative(root, 'downloads.failure')).toHaveLength(0);
  await press(findNative(root, 'catalog.items.header.back')[0]);
  await press(findNative(root, 'library.downloads')[0]);
  expect(findNative(root, 'downloads.failure')).toHaveLength(1);
  await press(findNative(root, 'downloads.cancel')[0]);
  expect(localApp.learningDownloads().getSnapshot().job?.state).toBe(
    'canceled',
  );
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  await press(findNative(root, 'downloads.header.back')[0]);
  await press(findNative(root, 'library.downloads')[0]);
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  expect(findNative(root, 'downloads.resume')).toHaveLength(0);
  expect(
    mockNetwork.mock.calls.filter(
      ([url]) => url.includes('/lessons/') || url.includes('/decks/'),
    ),
  ).toHaveLength(1);
  await press(findNative(root, 'downloads.start')[0]);
  await press(findNative(root, 'downloads.confirm')[0]);
  expect(findNative(root, 'downloads.resume')).toHaveLength(1);
  fail = false;
  await press(findNative(root, 'downloads.resume')[0]);
  expect(localApp.learningDownloads().getSnapshot().job?.state).toBe('ready');
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  expect(
    findNative(root, 'downloads.start')[0].props.accessibilityState.disabled,
  ).toBe(true);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT COUNT(*) count FROM review_cards',
      )
    ).rows[0].count,
  ).toBe(0);
});
