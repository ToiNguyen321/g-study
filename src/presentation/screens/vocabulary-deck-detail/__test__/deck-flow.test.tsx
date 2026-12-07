import { AccessibilityInfo, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { createLocalApp, localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import App from '../../../../../App';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

let mockConnection: ReturnType<typeof openTestDatabase>;
let mockApp: ReturnType<typeof createLocalApp>;

jest.mock('@/di/local-app', () => {
  const actual = jest.requireActual('@/di/local-app');
  return {
    ...actual,
    get localApp() {
      return mockApp;
    },
  };
});

beforeEach(() => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  mockConnection = openTestDatabase();
  mockApp = createLocalApp(
    async () => mockConnection.database,
    () => new Date('2026-12-07T02:00:00Z'),
  );
});

afterEach(() => mockConnection.close());
afterAll(() => jest.restoreAllMocks());

async function seedDeck(archived: boolean) {
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const completed = await localApp.completeOnboarding(workspace.value.settings);
  if (completed.kind === 'left') throw completed.error;
  const scope = {
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  };
  const imported = await localApp.importVocabulary(
    scope,
    'vi',
    [{ term: 'habit', meaning: 'thói quen' }],
    'Everyday words',
  );
  if (imported.kind === 'left') throw imported.error;
  const repo = localApp.decks(scope);
  const id = imported.value.deckId;
  if (!id) throw new Error('Expected an imported deck');
  const loaded = await repo.get(id);
  if (loaded.kind === 'left' || !loaded.value) throw new Error('Missing deck');
  if (archived) {
    const result = await repo.setArchived(id, loaded.value.revision, true);
    if (result.kind === 'left') throw result.error;
  }
  return { repo, id, scope };
}

test('archived cards are read-only, then study becomes available after restore', async () => {
  const { repo, id } = await seedDeck(true);
  const root = await render(<App />);
  await press(findNative(root, 'navigation.tab.vocabulary')[0]);
  await press(findNative(root, 'vocabulary.quick.decks')[0]);
  expect(findNative(root, `deck.row.${id}`)).toHaveLength(0);
  await press(findNative(root, 'deck.tab.archived')[0]);
  await press(findNative(root, `deck.row.${id}`)[0]);
  expect(findNative(root, 'deck.detail.archived')).toHaveLength(1);
  expect(findNative(root, 'deck.detail.study')).toHaveLength(0);
  expect(findNative(root, 'deck.detail.actions')).toHaveLength(0);
  await press(findNative(root, 'deck.detail.restore')[0]);
  expect(await repo.get(id)).toMatchObject({
    kind: 'right',
    value: { archived: false },
  });
  expect(findNative(root, 'deck.detail.archived')).toHaveLength(0);
  expect(findNative(root, 'deck.detail.actions')).toHaveLength(1);
  await press(findNative(root, 'deck.detail.study')[0]);
  expect(
    findNative(root, 'review.start')[0].props.accessibilityState.disabled,
  ).toBe(false);
});

test('a personal deck can be found by name and opened as a study source', async () => {
  const { id } = await seedDeck(false);
  const root = await render(<App />);
  await press(findNative(root, 'navigation.tab.vocabulary')[0]);
  await press(findNative(root, 'vocabulary.studyList')[0]);
  await press(findNative(root, 'review.deck.open')[0]);
  await press(findNative(root, 'review.deck.tab.deck')[0]);
  const search = root
    .findAllByType(TextInput)
    .find(input => input.props.testID === 'review.source.search')!;
  await act(async () => search.props.onChangeText('unknown deck'));
  expect(findNative(root, `review.deck.option.deck.${id}`)).toHaveLength(0);
  await act(async () => search.props.onChangeText('everyday'));
  await press(findNative(root, `review.deck.option.deck.${id}`)[0]);
  expect(
    findNative(root, 'review.deck.open')[0].props.accessibilityLabel,
  ).toContain('Everyday words');
  await press(findNative(root, 'review.setup.options')[0]);
  await press(findNative(root, 'review.filter.due')[0]);
  expect(findNative(root, 'review.noDueHint')).toHaveLength(0);
  expect(findNative(root, 'review.setup.emptyReason')).toHaveLength(1);
  await press(findNative(root, 'review.filter.reset')[0]);
  await press(findNative(root, 'review.start')[0]);
  expect(findNative(root, 'review.card.term')[0].props.children).toBe('habit');
});

test('leaving study keeps the committed rating and the next run selects only the remaining card', async () => {
  const { id, scope } = await seedDeck(false);
  const imported = await localApp.importVocabulary(
    scope,
    'vi',
    [{ term: 'focus', meaning: 'tập trung' }],
    undefined,
    id,
  );
  if (imported.kind === 'left') throw imported.error;

  const root = await render(<App />);
  const click = async (testID: string) => press(findNative(root, testID)[0]);
  await click('navigation.tab.vocabulary');
  await click('vocabulary.studyList');
  await click('review.start');
  const reviewed = findNative(root, 'review.card.term')[0].props.children;
  await click('review.rating.good');
  const remaining = findNative(root, 'review.card.term')[0].props.children;
  expect(remaining).not.toBe(reviewed);
  await click('review.header.back');
  expect(findNative(root, 'review.header')).toHaveLength(0);
  expect(findNative(root, 'app.popup.surface')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT status, current_item_id FROM review_study_sessions',
      )
    ).rows,
  ).toEqual([{ status: 'ended', current_item_id: null }]);
  expect(
    (await mockConnection.database.execute('SELECT rating FROM review_logs'))
      .rows,
  ).toEqual([{ rating: 'good' }]);

  await click('vocabulary.studyList');
  expect(findNative(root, 'review.resume')).toHaveLength(0);
  await click('review.start');
  expect(findNative(root, 'review.card.term')[0].props.children).toBe(
    remaining,
  );
});

test('reaching the daily goal offers free practice while there are still new cards', async () => {
  const { id, scope } = await seedDeck(false);
  const other = await localApp.importVocabulary(
    scope,
    'vi',
    [{ term: 'focus', meaning: 'tập trung' }],
    undefined,
  );
  if (other.kind === 'left') throw other.error;
  await mockConnection.database.execute(
    'UPDATE language_profiles SET daily_review_goal = 1 WHERE id = ?',
    [scope.languageProfileId],
  );
  const study = localApp.study(scope);
  const started = await study.start({
    deckId: id,
    mode: 'scheduled',
    reveal: 'quick',
    direction: 'targetToExplanation',
    filter: 'due_and_new',
    limit: 1,
  });
  if (started.kind === 'left') throw started.error;
  const attempt = started.value.current!;
  const rated = await study.rate(
    started.value.session.id,
    attempt.id,
    attempt.card.revision,
    'good',
    false,
  );
  if (rated.kind === 'left') throw rated.error;
  if (rated.value.session.status !== 'ended') {
    const ended = await study.finish(started.value.session.id);
    if (ended.kind === 'left') throw ended.error;
  }

  const root = await render(<App />);
  await press(findNative(root, 'navigation.tab.vocabulary')[0]);
  await press(findNative(root, 'vocabulary.studyList')[0]);
  expect(findNative(root, 'review.noDueHint')).toHaveLength(0);
  expect(findNative(root, 'review.setup.emptyReason')[0].props.children).toBe(
    translate('review.study.quotaReached'),
  );
  expect(findNative(root, 'review.startPractice')).toHaveLength(1);
});
