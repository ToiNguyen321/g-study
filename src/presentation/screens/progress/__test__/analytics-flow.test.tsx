import { FlatList, ScrollView, StyleSheet, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { ProgressScreen } from '../index';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { dayKey, shiftDay } from '@/domain/analytics/analytics';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  findByRole,
  press,
  render,
} from '../../../../../test-utils/render';
const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());

test('T20 opens separate Progress tabs, keeps the period and drills into the matching local history', async () => {
  const root = await render(<App />);
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
  expect(findByRole(root, 'tab').map(t => t.props.accessibilityLabel)).toEqual(
    [
      'home.title',
      'library.title',
      'vocabulary.title',
      'practice.title',
      'settings.title',
    ].map(key => translate(key as 'home.title')),
  );
  const workspace = await localApp.initialize();
  if (workspace.kind === 'left') throw workspace.error;
  const repo = localApp.analytics({
    ownerId: workspace.value.profile.id,
    languageProfileId: workspace.value.languageProfile.id,
  });
  const imported = await localApp.importVocabulary(
    {
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
    },
    'vi',
    [
      { term: 'habit', meaning: 'thói quen' },
      { term: 'focus', meaning: 'tập trung' },
      { term: 'practice', meaning: 'luyện tập' },
    ],
    undefined,
  );
  if (imported.kind === 'left') throw imported.error;
  const today = new Date();
  const readingEnd = new Date(today.getTime() - 60000);
  const listeningEnd = shiftDay(today, -10);
  listeningEnd.setHours(12);

  for (const [id, activity, end, duration] of [
    ['ui-reading', 'reading', readingEnd, 45000],
    ['ui-listening', 'listening', listeningEnd, 60000],
  ] as const) {
    await repo.saveSegment({
      id,
      ownerId: workspace.value.profile.id,
      languageProfileId: workspace.value.languageProfile.id,
      activity,
      materialId: null,
      startedAt: new Date(end.getTime() - duration).toISOString(),
      endedAt: end.toISOString(),
      activeDurationMs: duration,
      revision: 1,
    });
  }
  await press(findNative(root, 'navigation.tab.settings')[0]);
  await press(findNative(root, 'settings.minutes.open')[0]);
  const input = root
    .findAllByType(TextInput)
    .find(n => n.props.testID === 'analytics.goal.input')!;
  await act(async () => input.props.onChangeText('4'));
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect((await repo.preferences()).dailyMinutes).toBe(20);
  await act(async () => input.props.onChangeText('30'));
  await press(findNative(root, 'analytics.goal.save')[0]);
  expect((await repo.preferences()).dailyMinutes).toBe(30);
  await press(findNative(root, 'settings.minutes.header.back')[0]);
  await press(
    findByRole(root, 'tab').find(
      n => n.props.accessibilityLabel === translate('home.title'),
    )!,
  );
  await press(findNative(root, 'analytics.home.progress')[0]);
  expect(findNative(root, 'progress.screen.root')).toHaveLength(1);
  expect(findByRole(root.findByType(ProgressScreen), 'tab')).toHaveLength(4);
  const overview = root
    .findAllByType(ScreenWrapper)
    .find(node => node.props.testID === 'progress.overview.screen')
    ?.findAllByType(ScrollView)[0];
  expect(
    findNative(root, 'progress.overview.analytics.durationTitle')[0].props
      .children,
  ).toBe('< 1 phút');
  expect(findNative(root, 'progress.insight.due')[0].props.children).toBe(
    'Bạn có 3 thẻ sẵn sàng học.',
  );
  // Each scrollable screen keeps its content insets inside the viewport.
  expect(overview?.props.automaticallyAdjustsScrollIndicatorInsets).toBe(false);
  expect(StyleSheet.flatten(overview?.props.style)).toEqual({ flex: 1 });

  await press(findNative(root, 'analytics.tab.skills')[0]);
  await press(findNative(root, 'analytics.skill.history.dictation')[0]);
  expect(findNative(root, 'progress.history.ui-listening')).toHaveLength(0);
  await press(findNative(root, 'analytics.history.filter.open')[0]);
  await press(findNative(root, 'analytics.history.filter.dictation')[0]);
  expect(findNative(root, 'progress.history.ui-reading')).toHaveLength(0);
  await press(findNative(root, 'analytics.history.filter.open')[0]);
  await press(
    findNative(root, 'analytics.history.filter.listeningAndDictation')[0],
  );

  await press(
    findNative(
      root
        .findAllByType(FlatList)
        .find(node => node.props.testID === 'progress.history.screen')!,
      'analytics.range.open',
    )[0],
  );
  await press(findNative(root, 'analytics.range.30')[0]);
  expect(findNative(root, 'progress.history.ui-listening')).toHaveLength(1);
  expect(findNative(root, 'progress.history.ui-reading')).toHaveLength(0);

  await press(findNative(root, 'analytics.tab.skills')[0]);
  await press(findNative(root, 'analytics.tab.history')[0]);
  expect(findNative(root, 'progress.history.ui-listening')).toHaveLength(1);
  expect(findNative(root, 'progress.history.ui-reading')).toHaveLength(0);

  const history = root
    .findAllByType(FlatList)
    .find(node => node.props.testID === 'progress.history.screen');
  expect(history?.props.automaticallyAdjustsScrollIndicatorInsets).toBe(false);
  expect(StyleSheet.flatten(history?.props.style)).toEqual({ flex: 1 });
  expect(
    StyleSheet.flatten(history?.props.contentContainerStyle),
  ).toMatchObject({
    paddingHorizontal: {
      phone: expect.any(Number),
      tablet: expect.any(Number),
    },
  });

  await press(findNative(root, 'analytics.tab.overview')[0]);
  const readingDay = dayKey(readingEnd);
  await press(findNative(root, `analytics.chart.point.${readingDay}`)[0]);
  expect(
    findNative(root, `analytics.chart.point.${readingDay}`)[0].props
      .accessibilityState.selected,
  ).toBe(true);
  expect(findNative(root, 'analytics.chart.history')).toHaveLength(1);

  const calendarMonth = () =>
    findNative(root, 'analytics.calendar.month')[0].props.children;
  const currentMonth = calendarMonth();
  await press(findNative(root, 'analytics.calendar.previous')[0]);
  expect(calendarMonth()).not.toBe(currentMonth);
  await press(findNative(root, 'analytics.calendar.next')[0]);
  expect(calendarMonth()).toBe(currentMonth);
  const readingCell = () =>
    findNative(root, `analytics.heatmap.${readingDay}`)[0];
  if (!readingCell())
    await press(findNative(root, 'analytics.calendar.previous')[0]);
  await press(readingCell());
  expect(findNative(root, 'progress.history.ui-reading')).toHaveLength(1);
  expect(findNative(root, 'progress.history.ui-listening')).toHaveLength(0);

  await press(findNative(root, 'analytics.tab.vocabulary')[0]);
  const vocabulary = root
    .findAllByType(ScreenWrapper)
    .find(node => node.props.testID === 'progress.vocabulary.screen')!;
  expect(
    findNative(vocabulary, 'analytics.range.open')[0].props.accessibilityLabel,
  ).toContain('30');
  await press(findNative(root, 'analytics.vocabulary.reviewStats')[0]);
  expect(findNative(root, 'review.ebbinghaus.chart')).toHaveLength(1);
  await press(findNative(root, 'review.header.back')[0]);
  expect(
    findNative(root, 'analytics.tab.vocabulary')[0].props.accessibilityState
      .selected,
  ).toBe(true);
  await press(findNative(root, 'progress.header.back')[0]);
  expect(findNative(root, 'analytics.home.progress')).toHaveLength(1);
});
