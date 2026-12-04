import { StyleSheet } from 'react-native';

import { translate } from '@/locales/i18n';
import { ForgettingCurveChart } from '@/presentation/screens/review/components/forgetting-curve-chart';
import { styles } from '@/presentation/screens/review/styles';

import { findNative, render } from '../../../../../test-utils/render';

describe('[Review] ForgettingCurveChart', () => {
  it('wraps day retention chips so long milestone lists stay inside the card', async () => {
    const points = [
      { day: 0, retentionPercent: 100 },
      { day: 1, retentionPercent: 51 },
      { day: 3, retentionPercent: 14 },
      { day: 7, retentionPercent: 1 },
      { day: 14, retentionPercent: 0 },
      { day: 21, retentionPercent: 0 },
      { day: 30, retentionPercent: 0 },
    ];
    const root = await render(
      <ForgettingCurveChart points={points} testID="review.ebbinghaus.chart" />,
    );

    const chart = findNative(root, 'review.ebbinghaus.chart')[0];
    expect(chart).toBeDefined();
    expect(StyleSheet.flatten(styles.chartDaysRow)).toMatchObject({
      flexDirection: 'row',
      flexWrap: 'wrap',
    });
    const prefix = translate('review.curve.dayPrefix');
    for (const point of points) {
      const label = `${prefix}${point.day} (${point.retentionPercent}%)`;
      const matches = root.findAll(
        node => typeof node.type === 'string' && node.props.children === label,
      );
      expect(matches).toHaveLength(1);
    }
  });
});
