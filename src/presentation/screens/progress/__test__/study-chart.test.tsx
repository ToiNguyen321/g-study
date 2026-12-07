import { translate } from '@/locales/i18n';
import { findNative, press, render } from '../../../../../test-utils/render';
import { StudyTimeChart } from '../components/study-chart';

test('omits the plot when the period has no measured study time', async () => {
  const root = await render(
    <StudyTimeChart
      days={[
        { day: '2026-12-06', durationMs: 0, events: 1, fullTracking: false },
        { day: '2026-12-07', durationMs: 0, events: 0, fullTracking: true },
      ]}
      goalMinutes={20}
      range={7}
      onDay={jest.fn()}
    />,
  );

  expect(findNative(root, 'analytics.chart.point.2026-12-07')).toHaveLength(0);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.children === translate('analytics.chartNoTime'),
    ),
  ).toHaveLength(1);
});

test('labels an unmeasured day separately while preserving its day history', async () => {
  const onDay = jest.fn();
  const root = await render(
    <StudyTimeChart
      days={[
        { day: '2026-12-06', durationMs: 0, events: 1, fullTracking: false },
        {
          day: '2026-12-07',
          durationMs: 120000,
          events: 0,
          fullTracking: true,
        },
      ]}
      goalMinutes={20}
      range={7}
      onDay={onDay}
    />,
  );

  const unmeasured = findNative(root, 'analytics.chart.point.2026-12-06')[0];
  expect(unmeasured.props.accessibilityLabel).toContain(
    translate('analytics.unmeasured'),
  );
  await press(unmeasured);
  await press(findNative(root, 'analytics.chart.history')[0]);
  expect(onDay).toHaveBeenCalledWith('2026-12-06');
});
