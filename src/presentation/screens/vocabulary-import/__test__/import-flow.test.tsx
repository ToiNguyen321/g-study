import { Alert, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp, createLocalApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
} from '../../../../../test-utils/render';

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

beforeEach(async () => {
  mockConnection = openTestDatabase();
  mockApp = createLocalApp(
    async () => mockConnection.database,
    () => new Date('2026-12-05T01:00:00Z'),
  );
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const completed = await localApp.completeOnboarding(workspace.value.settings);
  if (completed.kind === 'left') throw completed.error;
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  mockConnection.close();
});

async function enter(root: ReactTestInstance, testID: string, text: string) {
  const input = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === testID);
  expect(input).toBeDefined();
  await act(async () => input!.props.onChangeText(text));
}
async function startImport() {
  const root = await render(<App />);
  await press(
    findByRole(root, 'tab').find(
      node => node.props.accessibilityLabel === translate('vocabulary.title'),
    )!,
  );
  // Long text actions live outside the compact header.
  const header = findNative(root, 'vocabulary.header')[0];
  expect(findNative(header, 'vocabulary.import')).toHaveLength(0);
  expect(findNative(header, 'vocabulary.decks')).toHaveLength(0);
  await press(findNative(root, 'vocabulary.actions')[0]);
  await press(findNative(root, 'vocabulary.import')[0]);
  expect(findNative(root, 'import.screen')).toHaveLength(1);
  return root;
}
async function preview(root: ReactTestInstance) {
  jest.useFakeTimers();
  await press(findNative(root, 'import.preview')[0]);
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  jest.useRealTimers();
  expect(findNative(root, 'import.preview.screen')).toHaveLength(1);
}

test('compact import previews, edits, deselects and commits real data before opening its deck', async () => {
  const root = await startImport();
  await enter(root, 'import.input', 'habit | thói quen\nskill | kỹ năng');
  await preview(root);
  // Tools are hidden until requested, leaving the list and fixed save action visible.
  expect(
    findByRole(root, 'button').some(
      node => node.props.accessibilityLabel === translate('import.selectAll'),
    ),
  ).toBe(false);
  jest.useFakeTimers();
  await enter(root, 'import.row.0.meaning', 'tập quán');
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  jest.useRealTimers();
  await press(findNative(root, 'import.row.1.select')[0]);
  await press(findNative(root, 'import.save')[0]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT meaning FROM vocabulary_senses',
      )
    ).rows,
  ).toEqual([{ meaning: 'tập quán' }]);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary_deck_items',
      )
    ).rows[0].count,
  ).toBe(1);
  const viewDeck = findByRole(root, 'button').find(
    node => node.props.accessibilityLabel === translate('deck.view'),
  );
  expect(viewDeck).toBeDefined();
  await press(viewDeck!);
  expect(
    findByRole(root, 'button').some(
      node => node.props.accessibilityLabel === translate('deck.study'),
    ),
  ).toBe(true);
});

test('save failure keeps the preview editable and retry commits without duplication', async () => {
  const root = await startImport();
  await enter(root, 'import.input', 'habit | thói quen');
  await preview(root);
  await mockConnection.database.execute(
    "CREATE TRIGGER fail_ui_import BEFORE INSERT ON vocabulary_senses BEGIN SELECT RAISE(ABORT, 'fixture'); END",
  );
  await press(findNative(root, 'import.save')[0]);
  expect(findNative(root, 'import.preview.screen')).toHaveLength(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary',
      )
    ).rows[0].count,
  ).toBe(0);
  expect(
    root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'import.row.0.meaning')?.props.value,
  ).toBe('thói quen');
  await mockConnection.database.execute('DROP TRIGGER fail_ui_import');
  await press(findNative(root, 'import.save')[0]);
  expect(findNative(root, 'import.preview.screen')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary_decks',
      )
    ).rows[0].count,
  ).toBe(1);
});

test('missing meanings require explicit confirmation; cancel keeps the preview and creates no card', async () => {
  const root = await startImport();
  await enter(root, 'import.input', 'untranslated');
  await preview(root);
  const alert = jest.spyOn(Alert, 'alert');
  await press(findNative(root, 'import.save')[0]);
  expect(alert).toHaveBeenCalledWith(
    translate('import.confirmTitle'),
    expect.stringContaining(translate('import.allowMissingMeanings')),
    expect.any(Array),
  );
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary',
      )
    ).rows[0].count,
  ).toBe(0);
  await act(async () => {
    alert.mock.calls[0][2]![0].onPress?.();
  });
  expect(findNative(root, 'import.preview.screen')).toHaveLength(1);
  await press(findNative(root, 'import.save')[0]);
  await act(async () => {
    await alert.mock.calls[1][2]![1].onPress?.();
  });
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary',
      )
    ).rows[0].count,
  ).toBe(1);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM review_cards',
      )
    ).rows[0].count,
  ).toBe(0);
});

test('rechecking a stale preview preserves row edits and requests consent for the newly existing word', async () => {
  const root = await startImport();
  await enter(root, 'import.input', 'habit | thói quen');
  await preview(root);
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const result = await localApp.importVocabulary(
    {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    },
    'vi',
    [{ term: 'habit', meaning: 'tập quán' }],
  );
  if (result.kind === 'left') throw result.error;
  await press(findNative(root, 'import.save')[0]);
  expect(
    findNative(root, 'import.save')[0].props.accessibilityState.disabled,
  ).toBe(true);
  const recheck = findByRole(root, 'button').find(
    node =>
      node.props.accessibilityLabel === translate('import.refreshPreview'),
  );
  expect(recheck).toBeDefined();
  jest.useFakeTimers();
  await press(recheck!);
  await act(async () => {
    jest.advanceTimersByTime(350);
  });
  jest.useRealTimers();
  expect(
    root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'import.row.0.meaning')?.props.value,
  ).toBe('thói quen');
  const alert = jest.spyOn(Alert, 'alert');
  await press(findNative(root, 'import.save')[0]);
  expect(alert.mock.calls[0][1]).toContain(
    translate('import.allowNewMeanings'),
  );
  await act(async () => {
    await alert.mock.calls[0][2]![1].onPress?.();
  });
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary_senses',
      )
    ).rows[0].count,
  ).toBe(2);
  expect(
    (
      await mockConnection.database.execute(
        'SELECT count(*) AS count FROM vocabulary_decks',
      )
    ).rows[0].count,
  ).toBe(1);
});

test('opening a newly imported deck does not offer to resume an unfinished session from another custom deck', async () => {
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const scope = {
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  };
  const old = await localApp.importVocabulary(
    scope,
    'vi',
    [{ term: 'old', meaning: 'cũ' }],
    'Old deck',
  );
  if (old.kind === 'left') throw old.error;
  const started = await localApp.study(scope).start({
    deckId: old.value.deckId,
    mode: 'scheduled',
    reveal: 'quick',
    direction: 'targetToExplanation',
    filter: 'due_and_new',
    limit: 20,
  });
  if (started.kind === 'left') throw started.error;
  const root = await startImport();
  await enter(root, 'import.input', 'new | mới');
  await preview(root);
  await press(findNative(root, 'import.save')[0]);
  await press(
    findByRole(root, 'button').find(
      node => node.props.accessibilityLabel === translate('deck.view'),
    )!,
  );
  await press(
    findByRole(root, 'button').find(
      node => node.props.accessibilityLabel === translate('deck.study'),
    )!,
  );
  expect(findNative(root, 'review.resume')).toHaveLength(0);
  expect(
    (
      await mockConnection.database.execute(
        "SELECT deck_id FROM review_study_sessions WHERE status = 'active'",
      )
    ).rows,
  ).toEqual([{ deck_id: old.value.deckId }]);
});
