import { ScrollView, StyleSheet, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));

afterEach(() => jest.restoreAllMocks());
afterAll(() => mockConnection.close());

test('Settings loads the saved minute goal, keeps a failed draft and saves the off state explicitly', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);

  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const goals = localApp.analytics({
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  });
  await goals.setGoal(45);
  await press(findNative(root, 'navigation.tab.settings')[0]);

  const db = mockConnection.database;
  const execute = db.execute.bind(db);
  let rejectRead = true;
  let holdRead = false;
  let rejectSave = false;
  let releaseRead = () => {};
  jest.spyOn(db, 'execute').mockImplementation(async (sql, args) => {
    if (sql.startsWith('SELECT * FROM study_preferences')) {
      if (rejectRead) {
        rejectRead = false;
        throw new Error('Read unavailable for this test.');
      }
      if (holdRead) {
        await new Promise<void>(resolve => {
          releaseRead = resolve;
        });
      }
    }
    if (sql.startsWith('UPDATE study_preferences') && rejectSave) {
      throw new Error('Write unavailable for this test.');
    }
    return execute(sql, args);
  });

  await press(findNative(root, 'settings.minutes.open')[0]);
  expect(findNative(root, 'settings.minutes.retry')).toHaveLength(1);
  expect(findNative(root, 'analytics.goal.input')).toHaveLength(0);
  const footer = findNative(root, 'settings.minutes.screen.footer')[0];
  expect(
    findNative(footer, 'analytics.goal.save')[0].props.accessibilityState
      .disabled,
  ).toBe(true);

  holdRead = true;
  await press(findNative(root, 'settings.minutes.retry')[0]);
  expect(findNative(root, 'analytics.goal.input')).toHaveLength(0);
  await act(async () => {
    holdRead = false;
    releaseRead();
  });
  const input = () =>
    root
      .findAllByType(TextInput)
      .find(node => node.props.testID === 'analytics.goal.input')!;
  expect(input().props.value).toBe('45');
  expect(input().props.placeholder).toBe(
    translate('settings.minutes.placeholder'),
  );
  expect(input().props.accessibilityLabel).toBe(
    translate('settings.minutes.field'),
  );
  for (const invalid of ['', '4', '181', '20.5']) {
    await act(async () => input().props.onChangeText(invalid));
    expect(input().props.value).toBe(invalid);
    await press(findNative(root, 'analytics.goal.save')[0]);
    expect((await goals.preferences()).dailyMinutes).toBe(45);
    expect(
      root.findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.children === translate('analytics.goalError'),
      ).length,
    ).toBeGreaterThan(0);
  }

  const form = root
    .findAllByType(ScreenWrapper)
    .find(node => node.props.testID === 'settings.minutes.screen')!;
  const scroll = form.findByType(ScrollView);
  expect(StyleSheet.flatten(scroll.props.style)).toEqual({ flex: 1 });
  expect(scroll.props.automaticallyAdjustsScrollIndicatorInsets).toBe(false);
  expect(findNative(scroll, 'analytics.goal.save')).toHaveLength(0);

  await act(async () => input().props.onChangeText('30'));
  rejectSave = true;
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect(input().props.value).toBe('30');
  expect((await goals.preferences()).dailyMinutes).toBe(45);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.accessibilityRole === 'alert' &&
        node.props.children === translate('settings.minutes.saveError'),
    ),
  ).toHaveLength(1);

  rejectSave = false;
  await press(findNative(root, 'analytics.goal.toggle')[0]);
  expect(findNative(root, 'analytics.goal.input')).toHaveLength(0);
  await press(findNative(root, 'analytics.goal.toggle')[0]);
  expect(input().props.value).toBe('30');
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect((await goals.preferences()).dailyMinutes).toBe(30);
  await act(async () => input().props.onChangeText(' 180 '));
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect((await goals.preferences()).dailyMinutes).toBe(180);
  await press(findNative(root, 'analytics.goal.toggle')[0]);
  expect((await goals.preferences()).dailyMinutes).toBe(180);
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect((await goals.preferences()).dailyMinutes).toBeNull();

  await press(findNative(root, 'settings.minutes.header.back')[0]);
  expect(
    findNative(root, 'settings.minutes.open')[0].props.accessibilityLabel,
  ).toContain(translate('settings.minutes.off'));
  await press(findNative(root, 'settings.minutes.open')[0]);
  await press(findNative(root, 'analytics.goal.toggle')[0]);
  expect(input().props.value).toBe('20');
  expect((await goals.preferences()).dailyMinutes).toBeNull();
});

test('Settings scrolls to app information and opens offline legal documents', async () => {
  const root = await render(
    <App buildInfo={{ version: '1.4.2', build: '29' }} />,
  );
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.study.open')[0]);
  const reviewInput = root
    .findAllByType(TextInput)
    .find(node => node.props.testID === 'settings.learning.goal')!;
  expect(reviewInput.props.accessibilityLabel).toBe(
    translate('settings.learning.dailyGoal'),
  );
  expect(reviewInput.props.placeholder).toBe(
    translate('settings.learning.goalPlaceholder'),
  );
  expect(reviewInput.props.value).toBe('20');
  await press(findNative(root, 'settings.study.header.back')[0]);
  const wrapper = root
    .findAllByType(ScreenWrapper)
    .find(screen => screen.props.testID === 'settings.screen.root');
  expect(wrapper?.props.safeAreaEdges).toEqual(['left', 'right']);
  expect(findNative(root, 'settings.appInfo')).toHaveLength(1);
  await press(findNative(root, 'settings.about.open')[0]);
  expect(findNative(root, 'settings.about.version')[0].props.children).toBe(
    `${translate('settings.about.version')} 1.4.2`,
  );
  await press(findNative(root, 'settings.about.screen.header.back')[0]);
  await press(findNative(root, 'settings.privacy.open')[0]);
  expect(findNative(root, 'settings.privacy.screen')).toHaveLength(1);
  await press(findNative(root, 'settings.privacy.screen.header.back')[0]);
  await press(findNative(root, 'settings.terms.open')[0]);
  expect(findNative(root, 'settings.terms.screen')).toHaveLength(1);
});
