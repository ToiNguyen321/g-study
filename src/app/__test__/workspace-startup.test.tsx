import { Text, View } from 'react-native';
import { act } from 'react-test-renderer';
import {
  LocalWorkspaceProvider,
  useLocalWorkspace,
  useLocalWorkspaceActions,
} from '../local-workspace-provider';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import type { ResultState } from '@/core/result-state';
import { InvalidActiveProfileError } from '@/domain/entities/local-profile/local-workspace';
import { DatabaseMigrationError } from '@/data/datasources/local/sqlite/migration-error';
import { findNative, press, render } from '../../../test-utils/render';
import { translate } from '@/locales/i18n';
import { classifyStartupError } from '../startup-error';

const record = {
  ownerId: 'owner',
  createdAt: '2026-12-06T00:00:00.000Z',
  updatedAt: '2026-12-06T00:00:00.000Z',
  deletedAt: null,
  revision: 1,
};
const workspace: LocalWorkspace = {
  profile: { id: 'owner', createdAt: record.createdAt },
  languageProfile: {
    ...record,
    id: 'language',
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    locale: 'en-US',
    dailyReviewGoal: 20,
    preferredVoice: null,
  },
  settings: {
    ...record,
    id: 'settings',
    activeLanguageProfileId: 'language',
    aiEnabled: false,
    providerConfigId: null,
    uiLocale: 'vi',
    themeMode: 'system',
    autoSaveHighlightedVocabulary: true,
    onboardingCompleted: true,
    onboardingMaterialId: null,
  },
};
function Content() {
  const current = useLocalWorkspace();
  const { reloadWorkspace } = useLocalWorkspaceActions();
  return (
    <View testID="usable-content">
      <Text>{current.profile.id}</Text>
      <Text
        testID="reload"
        onPress={() => {
          void reloadWorkspace();
        }}
      >
        Reload
      </Text>
    </View>
  );
}
const fallback = (node: React.ReactNode) => node;
const failure = (cause: unknown): ResultState<LocalWorkspace> => ({
  kind: 'left',
  error: { code: 'storage', cause },
});

test('loading → rejected initialization → bounded retry → recovery, with no raw secret/SQL in the UI', async () => {
  let finish: ((r: ResultState<LocalWorkspace>) => void) | undefined;
  const initialize = jest
    .fn<Promise<ResultState<LocalWorkspace>>, []>()
    .mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finish = resolve;
        }),
    )
    .mockResolvedValueOnce({ kind: 'right', value: workspace });
  const root = await render(
    <LocalWorkspaceProvider initialize={initialize} renderFallback={fallback}>
      <Content />
    </LocalWorkspaceProvider>,
  );
  expect(findNative(root, 'local-app.screen.loading')).toHaveLength(1);
  expect(findNative(root, 'usable-content')).toHaveLength(0);
  await act(async () => {
    finish?.(failure(new Error('SQLITE_BUSY private-path-secret')));
  });
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(1);
  expect(
    root
      .findAll(
        n => typeof n.type === 'string' && typeof n.props.children === 'string',
      )
      .map(n => n.props.children)
      .join(' '),
  ).not.toContain('private-path-secret');
  await press(findNative(root, 'local-app.button.retry')[0]);
  expect(initialize).toHaveBeenCalledTimes(2);
  expect(findNative(root, 'usable-content')).toHaveLength(1);
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(0);
});
test('rapid retry presses coalesce and repeated transient failures stop after three manual retries', async () => {
  let release: ((r: ResultState<LocalWorkspace>) => void) | undefined;
  const initialize = jest
    .fn<Promise<ResultState<LocalWorkspace>>, []>()
    .mockResolvedValue(failure(new Error('database is locked')));
  const root = await render(
    <LocalWorkspaceProvider initialize={initialize} renderFallback={fallback}>
      <Content />
    </LocalWorkspaceProvider>,
  );
  initialize.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        release = resolve;
      }),
  );
  const button = findNative(root, 'local-app.button.retry')[0];
  await act(async () => {
    button.props.onClick({ currentTarget: 1, target: 1, nativeEvent: {} });
    button.props.onClick({ currentTarget: 1, target: 1, nativeEvent: {} });
  });
  expect(initialize).toHaveBeenCalledTimes(2);
  await act(async () => {
    release?.(failure(new Error('database is locked')));
  });
  await press(findNative(root, 'local-app.button.retry')[0]);
  await press(findNative(root, 'local-app.button.retry')[0]);
  expect(initialize).toHaveBeenCalledTimes(4);
  expect(
    findNative(root, 'local-app.button.retry')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.children === translate('startup.retryLimit'),
    ).length,
  ).toBeGreaterThan(0);
});
test('unsupported schema offers guidance rather than repeatedly running an upgrade or wiping data', async () => {
  const initialize = jest
    .fn()
    .mockResolvedValue(
      failure(new DatabaseMigrationError('unsupportedVersion', 999, 26)),
    );
  const root = await render(
    <LocalWorkspaceProvider initialize={initialize} renderFallback={fallback}>
      <Content />
    </LocalWorkspaceProvider>,
  );
  expect(findNative(root, 'local-app.button.retry')).toHaveLength(0);
  await press(findNative(root, 'local-app.button.help')[0]);
  expect(
    root.findAll(
      n =>
        typeof n.type === 'string' &&
        n.props.children === translate('startup.helpDescription'),
    ).length,
  ).toBeGreaterThan(0);
  expect(initialize).toHaveBeenCalledTimes(1);
});
test('failed reload keeps hydrated content mounted and displays a recovery banner', async () => {
  const initialize = jest
    .fn<Promise<ResultState<LocalWorkspace>>, []>()
    .mockResolvedValueOnce({ kind: 'right', value: workspace })
    .mockRejectedValueOnce(new Error('database temporarily unavailable'))
    .mockResolvedValue({ kind: 'right', value: workspace });
  const root = await render(
    <LocalWorkspaceProvider initialize={initialize} renderFallback={fallback}>
      <Content />
    </LocalWorkspaceProvider>,
  );
  await act(async () => {
    findNative(root, 'reload')[0].props.onPress();
  });
  expect(findNative(root, 'usable-content')).toHaveLength(1);
  expect(findNative(root, 'local-app.cachedError')).toHaveLength(1);
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(0);
  await press(findNative(root, 'local-app.button.retry')[0]);
  expect(findNative(root, 'usable-content')).toHaveLength(1);
  expect(findNative(root, 'local-app.cachedError')).toHaveLength(0);
});
test('invalid active profile requires explicit recovery and a rejected recovery remains visible', async () => {
  const initialize = jest
    .fn<Promise<ResultState<LocalWorkspace>>, []>()
    .mockResolvedValueOnce(failure(new InvalidActiveProfileError()))
    .mockResolvedValue({ kind: 'right', value: workspace });
  const recover = jest
    .fn()
    .mockRejectedValueOnce(new Error('Recovery failed safely'))
    .mockResolvedValue({ kind: 'right', value: undefined });
  const root = await render(
    <LocalWorkspaceProvider
      initialize={initialize}
      recoverInvalidWorkspace={recover}
      renderFallback={fallback}
    >
      <Content />
    </LocalWorkspaceProvider>,
  );
  await press(findNative(root, 'local-app.button.recover')[0]);
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(1);
  await press(findNative(root, 'local-app.button.recover')[0]);
  expect(findNative(root, 'usable-content')).toHaveLength(1);
  expect(recover).toHaveBeenCalledTimes(2);
});
test('classification distinguishes transient native locks from unsupported schema/native installation issues', () => {
  expect(classifyStartupError(new Error('SQLITE_BUSY'))).toEqual({
    kind: 'temporary',
    retryable: true,
  });
  expect(
    classifyStartupError(new Error('no such table: user_private_table')),
  ).toEqual({ kind: 'schema', retryable: false });
  expect(classifyStartupError(new Error('Base module not found'))).toEqual({
    kind: 'native',
    retryable: false,
  });
});
