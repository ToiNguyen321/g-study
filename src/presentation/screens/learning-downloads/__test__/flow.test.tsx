import { AppState, FlatList, ScrollView } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { learningPackFixture } from '../../../../../test-utils/learning-pack-fixture';
import {
  render,
  press,
  findNative,
  findByRole,
  skipOnboarding,
} from '../../../../../test-utils/render';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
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
function waitForJob(state: 'paused' | 'ready') {
  const batch = localApp.learningDownloads();
  if (batch.getSnapshot().job?.state === state) return Promise.resolve();
  return new Promise<void>(resolve => {
    const unsubscribe = batch.subscribe(() => {
      if (batch.getSnapshot().job?.state === state) {
        unsubscribe();
        resolve();
      }
    });
  });
}

test('confirmed level preselects both kinds; consent starts one batch, tab navigation/pause/resume preserves it, and download creates no cards', async () => {
  AppState.currentState = 'active';
  mockNetwork.mockImplementation(async url =>
    url.endsWith('manifest.json')
      ? JSON.stringify(f.manifest)
      : url.endsWith('catalog.json')
      ? f.catalogRaw
      : f.records.find(i => url.includes(i.id))!.raw,
  );
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const scope = {
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  };
  await localApp.placement(scope).selectLevel('C1');
  const root = await render(<App />);
  await skipOnboarding(root);
  await act(async () => {
    await localApp.remoteUpdates().refresh(true);
  });
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.learning.content')[0]);
  expect(findNative(root, 'downloads.screen')).toHaveLength(1);
  expect(
    findNative(root, 'downloads.level.C1')[0].props.accessibilityState.selected,
  ).toBe(true);
  expect(
    findNative(root, 'downloads.kind.lesson')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  expect(
    findNative(root, 'downloads.kind.deck')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'downloads.clear')[0]);
  expect(findNative(root, 'downloads.start')[0].props.accessibilityLabel).toBe(
    translate('downloads.chooseSelection'),
  );
  expect(
    findNative(root, 'downloads.start')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await press(findNative(root, 'downloads.level.C1')[0]);
  await press(findNative(root, 'downloads.topics')[0]);
  const topicList = root
    .findAllByType(FlatList)
    .find(n => n.props.testID === 'downloads.topicList')!;
  expect(topicList).toBeDefined();
  let parent = topicList.parent;
  while (parent) {
    expect(parent.type).not.toBe(ScrollView);
    parent = parent.parent;
  }
  await press(findNative(root, 'downloads.topic.all')[0]);
  const itemCalls = () =>
    mockNetwork.mock.calls.filter(
      ([url]) => url.includes('/lessons/') || url.includes('/decks/'),
    );
  expect(itemCalls()).toHaveLength(0);
  await press(findNative(root, 'downloads.start')[0]);
  expect(findNative(root, 'downloads.confirm')).toHaveLength(1);
  expect(itemCalls()).toHaveLength(0);
  let release!: (raw: string) => void, started!: () => void;
  const pending = new Promise<void>(resolve => {
    started = resolve;
  });
  mockNetwork.mockImplementationOnce(() => {
    started();
    return new Promise(resolve => {
      release = resolve;
    });
  });
  await press(findNative(root, 'downloads.confirm')[0]);
  await pending;
  expect(localApp.learningDownloads().getSnapshot().job?.state).toBe('running');
  expect(
    findNative(root, 'downloads.progress.bar')[0].props.accessibilityValue.now,
  ).toBe(0);
  await press(findNative(root, 'downloads.header.back')[0]);
  await press(
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate('library.title'),
    )!,
  );
  await press(findNative(root, 'library.discover')[0]);
  await press(findNative(root, 'library.downloads')[0]);
  await press(findNative(root, 'downloads.pause')[0]);
  const paused = waitForJob('paused');
  await act(async () => {
    release(f.records[0].raw);
    await paused;
  });
  expect(itemCalls()).toHaveLength(1);
  expect(await localApp.remoteItems().registry()).toHaveLength(1);
  expect(
    findNative(root, 'downloads.progress.bar')[0].props.accessibilityValue.now,
  ).toBe(50);
  const ready = waitForJob('ready');
  await press(findNative(root, 'downloads.resume')[0]);
  await act(async () => {
    await ready;
  });
  expect(itemCalls()).toHaveLength(2);
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  expect(await localApp.remoteItems().registry()).toHaveLength(2);
  expect(
    (await mockConnection.database.execute('SELECT * FROM review_cards')).rows,
  ).toEqual([]);
  expect(
    (await mockConnection.database.execute('SELECT * FROM materials')).rows,
  ).toEqual([]);
  await press(findNative(root, 'downloads.header.back')[0]);
  expect(findNative(root, 'downloads.job')).toHaveLength(0);
  expect(findNative(root, 'learning.downloadSelection')).toHaveLength(0);
  expect(findNative(root, 'learning.metadata.retry')).toHaveLength(0);
  await press(findNative(root, 'catalog.folder.level.C1')[0]);
  expect(findNative(root, `learning.lesson.${f.records[0].id}`)).toHaveLength(
    1,
  );
  await press(findNative(root, 'catalog.items.header.back')[0]);
  await press(findNative(root, 'learning.kind.deck')[0]);
  await press(findNative(root, 'catalog.folder.level.C1')[0]);
  await press(findNative(root, `learning.deck.${f.records[1].id}`)[0]);
  expect(findNative(root, 'learning.deck.detail')).toHaveLength(1);
  expect(findNative(root, 'learning.deck.import')).toHaveLength(1);
  expect(
    (await mockConnection.database.execute('SELECT * FROM review_cards')).rows,
  ).toEqual([]);
});
