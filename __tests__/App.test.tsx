import { createDailyEnglish } from '@/domain/daily-english/service';
/**
 * @format
 */

import { StatusBar, StyleSheet } from 'react-native';
import { act } from 'react-test-renderer';

import type { ThemeMode } from '@/domain/entities/local-profile/theme-mode';
import { themes } from '@/styles/theme';
import { translate } from '@/locales/i18n';
import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';

import App from '../App';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { createUpdateChecker } from '@/domain/remote-updates/checker';
import { findByRole, findNative, press, render } from '../test-utils/render';

jest.mock('@/di/local-app', () => ({
  localApp: {
    remoteUpdates: () => mockUpdateChecker,
    dailyEnglish: () => mockDailyEnglish,
    reconcileRemoteContent: async () => {},
    updateNotices: () => ({
      list: async () => [],
      claimPresentation: async () => [],
      read: async () => {},
      dismiss: async () => {},
    }),
    invalidateRemoteUpdates: () => mockUpdateChecker.invalidate(),
    initialize: () => mockInitialize(),
    // Theme/startup tests isolate analytics storage at the app boundary. T20 has separate real-SQLite flow coverage.
    analytics: () => ({
      home: async () => ({
        preferences: {
          dailyMinutes: 20,
          trackingStartedAt: '2026-12-07T00:00:00Z',
        },
        week: [],
        today: { newWords: 0, reviewedCards: 0, submitted: 0 },
      }),
      preferences: async () => ({
        dailyMinutes: 20,
        trackingStartedAt: '2026-12-07T00:00:00Z',
      }),
    }),
    placement: () => ({ level: async () => null }),
    lessons: () => ({ progress: async () => [] }),
    learningCatalog: async () => ({ lessons: [], decks: [] }),
    setThemeMode: (scope: LocalWorkspace['settings'], mode: ThemeMode) =>
      mockSetThemeMode(scope, mode),
    library: () => ({
      list: async () => ({ kind: 'right', value: [] }),
    }),
    dashboard: () => ({
      today: async () => ({
        kind: 'right',
        value: {
          targetLanguage: 'en',
          dueCardsCount: 0,
          activeVocabularyCount: 0,
          continueReading: null,
          recentAttempts: [],
        },
      }),
      progress: async () => ({
        kind: 'right',
        value: {
          targetLanguage: 'en',
          activeVocabularyCount: 0,
          reviewLogsCount: 0,
          submittedAttemptsCount: 0,
          activeLocalDaysCount: 0,
          recentAttempts: [],
        },
      }),
    }),
  },
}));

const mockDailyEnglish = createDailyEnglish(
  {
    preferences: async () => ({ enabled: true, showTranslation: true }),
    setPreferences: async () => {},
    cached: async () => null,
    install: async () => {},
    today: async () => null,
  },
  { schemaVersion: 1, version: 1, items: [] },
  async () => {
    throw new Error('offline');
  },
  () => new Date(),
);
const mockInitialize = jest.fn<Promise<ResultState<LocalWorkspace>>, []>();
// Keep metadata unresolved: every startup/theme scenario must still render and remain usable.
const mockUpdateChecker = createUpdateChecker(
  {
    read: async () => ({ cache: null }),
    readAppPolicy: async () => null,
    commitAppPolicy: async () => {},
    commit: async () => {},
  },
  () => new Promise<string>(() => {}),
);
const mockSetThemeMode = jest.fn<
  Promise<ResultState<void>>,
  [LocalWorkspace['settings'], ThemeMode]
>();
const localRecord = {
  ownerId: 'owner',
  createdAt: '2026-12-02T02:00:00.000Z',
  updatedAt: '2026-12-02T02:00:00.000Z',
  deletedAt: null,
  revision: 1,
};
const workspace: LocalWorkspace = {
  profile: { id: localRecord.ownerId, createdAt: localRecord.createdAt },
  languageProfile: {
    ...localRecord,
    id: 'learning',
    targetLanguage: 'en',
    explanationLanguage: 'vi',
    locale: 'en-US',
    dailyReviewGoal: 20,
    preferredVoice: null,
  },
  settings: {
    ...localRecord,
    id: 'settings',
    activeLanguageProfileId: 'learning',
    aiEnabled: false,
    providerConfigId: null,
    uiLocale: 'vi',
    themeMode: 'system',
    autoSaveHighlightedVocabulary: true,
    onboardingCompleted: true,
    onboardingMaterialId: null,
  },
};

beforeEach(() => {
  mockSetThemeMode
    .mockReset()
    .mockResolvedValue({ kind: 'right', value: undefined });
  mockInitialize
    .mockReset()
    .mockResolvedValue({ kind: 'right', value: workspace });
});

test('opens Home and switches to Settings', async () => {
  const root = await render(
    <App buildInfo={{ version: '1.0.1', build: '12' }} />,
  );
  const [homeTab, libraryTab, vocabularyTab, practiceTab, settingsTab] =
    findByRole(root, 'tab');
  expect(libraryTab.props.accessibilityLabel).toBe(translate('library.title'));
  expect(vocabularyTab.props.accessibilityLabel).toBe(
    translate('vocabulary.title'),
  );
  expect(practiceTab.props.accessibilityLabel).toBe(
    translate('practice.title'),
  );
  expect(settingsTab.props.accessibilityLabel).toBe(
    translate('settings.title'),
  );
  expect(homeTab.props.accessibilityLabel).toBe(translate('home.title'));
  expect(homeTab.props.accessibilityState.selected).toBe(true);
  expect(homeTab.findByType(Icon).props.tone).toBe('action');
  expect(homeTab.findByType(Text).props.tone).toBe('action');
  expect(
    StyleSheet.flatten(
      findNative(homeTab, 'navigation.tab.home.icon')[0].props.style,
    ).backgroundColor,
  ).toBeUndefined();
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
  expect(findNative(root, 'settings.screen.root')).toHaveLength(0);

  await press(findNative(root, 'navigation.tab.settings')[0]);

  expect(findNative(root, 'settings.screen.root')).toHaveLength(1);
  expect(settingsTab.props.accessibilityState.selected).toBe(true);
  expect(settingsTab.findByType(Icon).props.tone).toBe('action');
  expect(settingsTab.findByType(Text).props.tone).toBe('action');
  expect(homeTab.findByType(Icon).props.tone).toBe('secondary');
  expect(
    StyleSheet.flatten(
      findNative(settingsTab, 'navigation.tab.settings.icon')[0].props.style,
    ).backgroundColor,
  ).toBeUndefined();
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('settings.appearance'),
    ),
  ).toHaveLength(1);

  expect(findNative(root, 'settings.header.back')).toHaveLength(0);
  await press(findNative(root, 'settings.about.open')[0]);
  expect(findNative(root, 'settings.about.version')[0].props.children).toBe(
    `${translate('settings.about.version')} 1.0.1`,
  );
  await press(findNative(root, 'settings.about.screen.header.back')[0]);
  await press(homeTab);
  expect(homeTab.props.accessibilityState.selected).toBe(true);
});

test('hiển thị lỗi mở dữ liệu và chỉ vào Trang chủ sau khi thử lại thành công', async () => {
  mockInitialize.mockResolvedValueOnce({
    kind: 'left',
    error: { code: 'storage', cause: new Error('test failure') },
  });
  const root = await render(<App />);
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(1);
  expect(findNative(root, 'home.screen.root')).toHaveLength(0);
  const [retryButton] = findNative(root, 'local-app.button.retry');
  await press(retryButton);
  expect(mockInitialize).toHaveBeenCalledTimes(2);
  expect(findNative(root, 'local-app.screen.error')).toHaveLength(0);
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
});
test('hiển thị trạng thái tải cho đến khi hồ sơ local sẵn sàng', async () => {
  let completeStartup: (() => void) | undefined;
  mockInitialize.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        completeStartup = () => resolve({ kind: 'right', value: workspace });
      }),
  );
  const root = await render(<App />);
  expect(findNative(root, 'local-app.screen.loading')).toHaveLength(1);
  expect(findNative(root, 'home.screen.root')).toHaveLength(0);
  expect(completeStartup).toBeDefined();
  await act(async () => {
    completeStartup?.();
  });
  expect(findNative(root, 'home.screen.root')).toHaveLength(1);
});

test('đọc chế độ tối trước khi mở màn hình và đổi theme khi chọn chế độ sáng', async () => {
  const settings = { ...workspace.settings, themeMode: 'dark' } as const;
  mockInitialize.mockResolvedValueOnce({
    kind: 'right',
    value: { ...workspace, settings },
  });
  const root = await render(<App />);
  const [home] = findNative(root, 'home.screen.root');
  expect(root.findByType(StatusBar).props.barStyle).toBe('light-content');
  expect(StyleSheet.flatten(home.props.style).backgroundColor).toBe(
    themes.dark.colors.bg.screen,
  );

  await press(findNative(root, 'navigation.tab.settings')[0]);
  const [system, light, dark] = findByRole(root, 'radio');
  expect(dark.props.accessibilityState.checked).toBe(true);
  expect(light.props.accessibilityLabel).toBe(
    translate('settings.appearance.light'),
  );
  await press(light);
  const [settingsScreen] = findNative(root, 'settings.screen.root');
  expect(StyleSheet.flatten(settingsScreen.props.style).backgroundColor).toBe(
    themes.light.colors.bg.screen,
  );
  expect(light.props.accessibilityState.checked).toBe(true);
  expect(root.findByType(StatusBar).props.barStyle).toBe('dark-content');
  expect(mockSetThemeMode).toHaveBeenCalledWith(settings, 'light');

  await press(system);
  expect(system.props.accessibilityState.checked).toBe(true);
  expect(mockSetThemeMode).toHaveBeenLastCalledWith(settings, 'system');
});

test('phục hồi giao diện đang lưu và báo lỗi khi cập nhật chế độ thất bại', async () => {
  let completeSave: ((result: ResultState<void>) => void) | undefined;
  mockSetThemeMode.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        completeSave = resolve;
      }),
  );
  const root = await render(<App />);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  const [system, light, dark] = findByRole(root, 'radio');

  await press(dark);
  const [screen] = findNative(root, 'settings.screen.root');
  expect(StyleSheet.flatten(screen.props.style).backgroundColor).toBe(
    themes.dark.colors.bg.screen,
  );
  expect(dark.props.accessibilityState).toMatchObject({
    checked: true,
    disabled: true,
  });
  expect(light.props.accessibilityState.disabled).toBe(true);

  await act(async () => {
    completeSave?.({
      kind: 'left',
      error: { code: 'storage', cause: new Error('test failure') },
    });
  });
  expect(system.props.accessibilityState).toMatchObject({
    checked: true,
    disabled: false,
  });
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('settings.appearance.saveError'),
    ),
  ).toHaveLength(1);

  await press(dark);
  expect(dark.props.accessibilityState).toMatchObject({
    checked: true,
    disabled: false,
  });
  expect(mockSetThemeMode).toHaveBeenCalledTimes(2);
});

test('theme Theo hệ thống đổi theo OS và chế độ Sáng giữ nguyên khi OS đổi', async () => {
  const { setTestSystemTheme } = jest.requireMock<{
    setTestSystemTheme(scheme: 'light' | 'dark'): void;
  }>('react-native-unistyles');
  const root = await render(<App />);
  await press(findNative(root, 'navigation.tab.settings')[0]);

  await act(async () => setTestSystemTheme('dark'));
  expect(root.findByType(StatusBar).props.barStyle).toBe('light-content');
  const [screen] = findNative(root, 'settings.screen.root');
  expect(StyleSheet.flatten(screen.props.style).backgroundColor).toBe(
    themes.dark.colors.bg.screen,
  );

  const [system, light] = findByRole(root, 'radio');
  await press(light);
  expect(root.findByType(StatusBar).props.barStyle).toBe('dark-content');
  await act(async () => setTestSystemTheme('light'));
  await act(async () => setTestSystemTheme('dark'));
  expect(light.props.accessibilityState.checked).toBe(true);
  expect(root.findByType(StatusBar).props.barStyle).toBe('dark-content');

  await press(system);
  expect(system.props.accessibilityState.checked).toBe(true);
  expect(root.findByType(StatusBar).props.barStyle).toBe('light-content');
  expect(mockSetThemeMode).toHaveBeenLastCalledWith(
    workspace.settings,
    'system',
  );
});
