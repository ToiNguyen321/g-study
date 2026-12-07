import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { dayKey, shiftDay } from '@/domain/analytics/analytics';
import type { DayActivity, AnalyticsRange } from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { fullDay, localDate, monthAndYear, shortDay } from './dates';
import { chartHeight, styles } from './styles';

const minute = 60000;

type Bucket = {
  key: string;
  first: string;
  last: string;
  duration: number | null;
};

function chartBuckets(
  days: DayActivity[],
  range: AnalyticsRange,
  yearly: boolean,
) {
  const buckets = new Map<string, Bucket>();
  for (const day of days) {
    const date = localDate(day.day);
    const key =
      range === 'all'
        ? day.day.slice(0, yearly ? 4 : 7)
        : range === 90
        ? dayKey(shiftDay(date, -((date.getDay() + 6) % 7)))
        : day.day;
    const value =
      day.tracked || day.fullTracking || day.durationMs > 0
        ? day.durationMs
        : null;
    const bucket = buckets.get(key);
    if (!bucket) {
      buckets.set(key, { key, first: day.day, last: day.day, duration: value });
    } else {
      bucket.last = day.day;
      if (value !== null) bucket.duration = (bucket.duration ?? 0) + value;
    }
  }
  return [...buckets.values()].slice(-90);
}

function durationLabel(duration: number | null) {
  if (duration === null) return translate('analytics.unmeasured');
  if (duration > 0 && duration < minute)
    return translate('analytics.underMinute');
  return `${Math.floor(duration / minute)} ${translate('analytics.minutes')}`;
}

function periodLabel(bucket: Bucket, group: 'day' | 'week' | 'month' | 'year') {
  if (group === 'year') return bucket.key;
  if (group === 'month') return monthAndYear.format(localDate(bucket.first));
  if (group === 'day') return fullDay.format(localDate(bucket.first));
  return `${shortDay.format(localDate(bucket.first))} – ${shortDay.format(
    localDate(bucket.last),
  )}`;
}

/** Study time uses one scale across the selected period. Gray ticks denote unmeasured days. */
export function StudyTimeChart({
  days,
  range,
  onDay,
  goalMinutes,
}: {
  days: DayActivity[];
  range: AnalyticsRange;
  goalMinutes: number | null;
  onDay: (day: string) => void;
}) {
  const [selected, setSelected] = useState<string>();
  const months = new Set(days.map(day => day.day.slice(0, 7))).size;
  const group =
    range === 'all'
      ? months > 90
        ? 'year'
        : 'month'
      : range === 90
      ? 'week'
      : 'day';
  const values = chartBuckets(days, range, group === 'year');
  const measured = values.filter(bucket => bucket.duration !== null);
  const hasStudyTime = measured.some(bucket => (bucket.duration ?? 0) > 0);
  const current =
    values.find(bucket => bucket.key === selected) ??
    measured
      .slice()
      .reverse()
      .find(bucket => (bucket.duration ?? 0) > 0) ??
    measured[measured.length - 1];
  const target = group === 'day' ? goalMinutes : null;
  const top = Math.max(
    0,
    target ?? 0,
    ...measured.map(bucket => (bucket.duration ?? 0) / minute),
  );
  const increment = Math.max(5, Math.ceil(top / 10) * 5);
  const max = increment * 2;
  const ticks = [max, increment, 0];
  const fits = values.length <= 7;
  const caption = {
    year: 'analytics.yearBuckets',
    month: 'analytics.monthBuckets',
    week: 'analytics.weekBuckets',
    day: 'analytics.dayBuckets',
  } as const;

  const plot = (
    <View style={[styles.plotColumns, fits && styles.fitColumns]}>
      <View pointerEvents="none" style={styles.gridLines}>
        {ticks.map(tick => (
          <View key={tick} style={styles.gridLine} />
        ))}
      </View>
      {target !== null && (
        <View
          pointerEvents="none"
          style={[styles.goalLine, { top: chartHeight * (1 - target / max) }]}
        />
      )}
      {values.map(bucket => {
        const isSelected = current?.key === bucket.key;
        const height = ((bucket.duration ?? 0) / minute / max) * chartHeight;
        return (
          <Pressable
            key={bucket.key}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            accessibilityLabel={`${periodLabel(bucket, group)}, ${durationLabel(
              bucket.duration,
            )}`}
            onPress={() => setSelected(bucket.key)}
            testID={`analytics.chart.point.${bucket.key}`}
            style={[
              styles.column,
              fits ? styles.fitColumn : styles.scrollColumn,
            ]}
          >
            <View style={styles.plot}>
              {height > 0 && (
                <View
                  style={[
                    styles.bar,
                    isSelected && styles.selectedBar,
                    { height: Math.max(3, height) },
                  ]}
                />
              )}
              {bucket.duration === null && (
                <View style={styles.unmeasuredTick} />
              )}
            </View>
            <Text
              variant="caption"
              align="center"
              tone={isSelected ? 'action' : 'secondary'}
            >
              {group === 'year'
                ? bucket.key
                : group === 'month'
                ? bucket.key.slice(5)
                : shortDay.format(localDate(bucket.key))}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <Card testID="analytics.chart">
      <Block gap="md">
        <View style={styles.chartHeading}>
          <Block gap="xs">
            <Text
              t18n="analytics.timeChart"
              variant="sectionTitle"
              accessibilityRole="header"
            />
            <Text t18n={caption[group]} variant="caption" tone="secondary" />
          </Block>
          {hasStudyTime && (
            <Text t18n="analytics.minutes" variant="caption" tone="secondary" />
          )}
        </View>
        {!hasStudyTime ? (
          <View style={styles.selection}>
            <Text
              t18n={
                measured.length
                  ? 'analytics.chartNoTime'
                  : 'analytics.chartUnmeasured'
              }
              tone="secondary"
            />
          </View>
        ) : (
          <>
            <View style={styles.chartBody}>
              <View style={styles.axis}>
                {ticks.map(tick => (
                  <Text key={tick} variant="caption" tone="secondary">
                    {tick}
                  </Text>
                ))}
              </View>
              {fits ? (
                plot
              ) : (
                <ScrollView
                  horizontal
                  style={styles.scrollingPlot}
                  contentContainerStyle={styles.chartScrollContent}
                  contentInsetAdjustmentBehavior="never"
                  automaticallyAdjustsScrollIndicatorInsets={false}
                >
                  {plot}
                </ScrollView>
              )}
            </View>
            {target !== null && (
              <View style={styles.legendItem}>
                <View style={styles.goalSample} />
                <Text variant="caption" tone="secondary">{`${translate(
                  'analytics.dailyMinutes',
                )} · ${target} ${translate('analytics.minutes')}`}</Text>
              </View>
            )}
            {current && (
              <View
                style={[styles.selection, styles.selectionRow]}
                testID="analytics.chart.selection"
              >
                <Block gap="xs">
                  <Text variant="caption" tone="secondary">
                    {periodLabel(current, group)}
                  </Text>
                  <Text variant="label">{durationLabel(current.duration)}</Text>
                </Block>
                {group === 'day' && (
                  <Button
                    variant="ghost"
                    t18n="analytics.chartDayHistory"
                    onPress={() => onDay(current.first)}
                    testID="analytics.chart.history"
                  />
                )}
              </View>
            )}
          </>
        )}
        <Text t18n="analytics.estimated" variant="caption" tone="secondary" />
      </Block>
    </Card>
  );
}
