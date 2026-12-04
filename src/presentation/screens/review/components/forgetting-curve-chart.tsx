import { View } from 'react-native';
import { Circle, Line, Path, Svg } from 'react-native-svg';
import { useUnistyles } from 'react-native-unistyles';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from '../styles';

type CurvePoint = {
  day: number;
  retentionPercent: number;
};

const chartWidth = 320;
const chartHeight = 132;
const padX = 12;
const padY = 12;

export function ForgettingCurveChart({
  points,
  testID,
}: {
  points: CurvePoint[];
  testID?: string;
}) {
  const { theme } = useUnistyles();
  const plotWidth = chartWidth - padX * 2;
  const plotHeight = chartHeight - padY * 2;
  const maxDay = Math.max(1, points[points.length - 1]?.day ?? 30);

  const coords = points.map(point => {
    const x = padX + (point.day / maxDay) * plotWidth;
    const y = padY + ((100 - point.retentionPercent) / 100) * plotHeight;
    return { ...point, x, y };
  });

  const linePath = coords
    .map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`,
    )
    .join(' ');
  const thresholdY = padY + 0.1 * plotHeight; // 90% Ebbinghaus optimal target line
  const bottomY = padY + plotHeight;

  return (
    <View style={styles.chartContainer} testID={testID}>
      <Svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 ${chartWidth} ${chartHeight}`}
      >
        <Line
          x1={padX}
          y1={bottomY}
          x2={chartWidth - padX}
          y2={bottomY}
          stroke={theme.colors.border.default}
          strokeWidth={1}
        />
        <Line
          x1={padX}
          y1={thresholdY}
          x2={chartWidth - padX}
          y2={thresholdY}
          stroke={theme.colors.status.success}
          strokeWidth={1.5}
          strokeDasharray="4 4"
        />
        {linePath ? (
          <Path
            d={linePath}
            fill="none"
            stroke={theme.colors.action.primary}
            strokeWidth={2.5}
          />
        ) : null}
        {coords.map(pt => (
          <Circle
            key={pt.day}
            cx={pt.x}
            cy={pt.y}
            r={3.5}
            fill={theme.colors.action.primary}
          />
        ))}
      </Svg>
      <View style={styles.chartDaysRow}>
        {points.map(pt => (
          <View key={pt.day} style={styles.chartPointChip}>
            <Text variant="caption" tone="secondary">
              {`${translate('review.curve.dayPrefix')}${pt.day} (${
                pt.retentionPercent
              }%)`}
            </Text>
          </View>
        ))}
      </View>
      <Text t18n="review.curve.target" variant="caption" tone="success" />
    </View>
  );
}
