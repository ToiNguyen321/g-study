import { AppState, TextInput, FlatList } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  remoteFixture,
  metadataFixture,
} from '../../../../../test-utils/remote-update-fixtures';
import {
  render,
  press,
  findNative,
  findByRole,
  skipOnboarding,
} from '../../../../../test-utils/render';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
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

test('1,500 metadata rows can be filtered/searched offline; opening an undownloaded detail and Back preserves session filters without fetching a body', async () => {
  AppState.currentState = 'active';
  const f = metadataFixture(1, 1500);
  f.source.lessons.forEach(
    (
      item: { level: string; title: string; topicIds: string[] },
      index: number,
    ) => {
      item.level = 'B1';
      item.topicIds = [index % 2 === 0 ? 'daily-life' : 'shopping'];
      item.title = `Learning item ${String(index).padStart(4, '0')}`;
    },
  );
  const sampleDeck = JSON.parse(remoteFixture('catalog')).decks[0];
  f.source.decks = Array.from({ length: 1000 }, (_, index) => ({
    ...sampleDeck,
    deckId: `fixture-deck-${index}`,
    level: 'B1',
    title: `Vocabulary item ${String(index).padStart(4, '0')}`,
  }));
  f.manifest.learningContent.deckCount = 1000;
  const catalogRaw = JSON.stringify(f.source),
    bytes = encodeUtf8(catalogRaw);
  f.manifest.learningContent.byteLength = bytes.length;
  f.manifest.learningContent.sha256 = sha256Hex(bytes);
  mockNetwork.mockImplementation(async url => {
    if (url.endsWith('manifest.json')) return f.manifestRaw();
    if (url.endsWith('catalog.json')) return catalogRaw;
    throw new Error('Unexpected body request');
  });
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  await localApp
    .placement({
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    })
    .selectLevel('B1');
  const root = await render(<App />);
  await skipOnboarding(root);
  await act(async () => {
    await localApp.remoteUpdates().refresh(true);
  });
  await press(
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate('library.title'),
    )!,
  );
  await press(findNative(root, 'library.discover')[0]);
  await press(findNative(root, 'catalog.folder.level.B1')[0]);
  await press(findNative(root, 'learning.catalog.filters')[0]);
  await press(findNative(root, 'learning.status.downloaded')[0]);
  await press(findNative(root, 'app.popup.dismiss')[0]);
  expect(findNative(root, 'learning.activeFilter')).toHaveLength(0);
  await press(findNative(root, 'learning.catalog.filters')[0]);
  expect(
    findNative(root, 'learning.status.all')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'learning.status.missing')[0]);
  await press(findNative(root, 'catalog.filters.apply')[0]);
  expect(findNative(root, 'learning.results')[0].props.children).toContain(
    '1500',
  );
  const pageData = () =>
    root
      .findAllByType(FlatList)
      .find(n => n.props.testID === 'learning.catalog.items')!.props.data;
  // Level opens the list directly. Topic is optional and changes only when the popup is applied.
  expect(findNative(root, 'catalog.topics')).toHaveLength(0);
  await press(findNative(root, 'learning.catalog.filters')[0]);
  await press(findNative(root, 'catalog.filter.topics')[0]);
  expect(findNative(root, 'catalog.filter.topicList')).toHaveLength(1);
  await press(findNative(root, 'catalog.filter.topic.shopping')[0]);
  await press(findNative(root, 'app.popup.dismiss')[0]);
  expect(findNative(root, 'learning.results')[0].props.children).toContain(
    '1500',
  );
  await press(findNative(root, 'learning.catalog.filters')[0]);
  await press(findNative(root, 'catalog.filter.topics')[0]);
  expect(
    findNative(root, 'catalog.filter.topic.all')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'catalog.filter.topic.shopping')[0]);
  await press(findNative(root, 'catalog.filters.apply')[0]);
  expect(findNative(root, 'learning.results')[0].props.children).toContain(
    '750',
  );
  expect(
    pageData().every((i: { topicIds: string[] }) =>
      i.topicIds.includes('shopping'),
    ),
  ).toBe(true);
  await press(findNative(root, 'learning.catalog.filters')[0]);
  await press(findNative(root, 'catalog.filter.topics')[0]);
  await press(findNative(root, 'catalog.filter.topic.all')[0]);
  await press(findNative(root, 'catalog.filters.apply')[0]);
  expect(pageData()).toHaveLength(20);
  await press(findNative(root, 'catalog.page.next')[0]);
  expect(pageData()[0].id).toBe('fixture-lesson-20');
  await press(findNative(root, 'catalog.page.choose')[0]);
  await act(async () =>
    root
      .findAllByType(TextInput)
      .find(n => n.props.testID === 'catalog.page.input')!
      .props.onChangeText('76'),
  );
  expect(
    findNative(root, 'catalog.page.go')[0].props.accessibilityState.disabled,
  ).toBe(true);
  await act(async () =>
    root
      .findAllByType(TextInput)
      .find(n => n.props.testID === 'catalog.page.input')!
      .props.onChangeText('75'),
  );
  await press(findNative(root, 'catalog.page.go')[0]);
  expect(pageData()[0].id).toBe('fixture-lesson-1480');
  expect(
    findNative(root, 'catalog.page.next')[0].props.accessibilityState.disabled,
  ).toBe(true);
  const search = () =>
    root
      .findAllByType(TextInput)
      .find(n => n.props.testID === 'learning.catalog.search')!;
  // Typing changes the input immediately, but filtering waits for the latest query.
  jest.useFakeTimers();
  await act(async () => search().props.onChangeText('unmatched draft'));
  await act(async () => jest.advanceTimersByTime(250));
  expect(pageData()).toHaveLength(20);
  await act(async () => search().props.onChangeText('Learning item 1499'));
  await act(async () => jest.advanceTimersByTime(299));
  expect(pageData()).toHaveLength(20);
  expect(search().props.value).toBe('Learning item 1499');
  await act(async () => jest.advanceTimersByTime(1));
  jest.useRealTimers();
  expect(findNative(root, 'learning.lesson.fixture-lesson-1499')).toHaveLength(
    1,
  );
  await press(findNative(root, 'learning.lesson.fixture-lesson-1499')[0]);
  expect(findNative(root, 'learning.lesson.download')).toHaveLength(1);
  expect(findNative(root, 'learning.startLesson')).toHaveLength(0);
  await press(findNative(root, 'learning.detail.header.back')[0]);
  expect(search().props.value).toBe('Learning item 1499');
  expect(findNative(root, 'learning.activeFilter')[0].props.children).toBe(
    translate('updates.new'),
  );
  jest.useFakeTimers();
  await press(findNative(root, 'learning.catalog.clearSearch')[0]);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(300);
  });
  jest.useRealTimers();
  await press(findNative(root, 'catalog.items.header.back')[0]);
  await press(findNative(root, 'learning.kind.deck')[0]);
  await press(findNative(root, 'catalog.folder.level.B1')[0]);
  await press(findNative(root, 'learning.catalog.filters')[0]);
  await press(findNative(root, 'learning.status.missing')[0]);
  await press(findNative(root, 'catalog.filters.apply')[0]);
  expect(pageData()).toHaveLength(20);
  expect(
    findNative(root, 'catalog.page.choose')[0].props.accessibilityLabel,
  ).toContain('1/50');
  await press(findNative(root, 'catalog.page.choose')[0]);
  await act(async () =>
    root
      .findAllByType(TextInput)
      .find(n => n.props.testID === 'catalog.page.input')!
      .props.onChangeText('50'),
  );
  await press(findNative(root, 'catalog.page.go')[0]);
  expect(pageData()[0].id).toBe('fixture-deck-980');
  jest.useFakeTimers();
  await act(async () => search().props.onChangeText('Vocabulary item 0999'));
  await act(async () => jest.advanceTimersByTime(299));
  expect(pageData()).toHaveLength(20);
  await act(async () => jest.advanceTimersByTime(1));
  jest.useRealTimers();
  expect(pageData()).toHaveLength(1);
  expect(pageData()[0].id).toBe('fixture-deck-999');
  expect(
    mockNetwork.mock.calls.every(
      ([url]) => url.endsWith('manifest.json') || url.endsWith('catalog.json'),
    ),
  ).toBe(true);
});
