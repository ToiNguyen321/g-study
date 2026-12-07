import { useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { dayKey } from '@/domain/analytics/analytics';
import type { DayActivity } from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { fullDay, localDate, monthAndYear } from './dates';
import { styles } from './styles';

const weekdays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

function firstOfMonth(key: string) {
  const date = localDate(key);
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function MonthArrow({
  previous = false,
  disabled,
  onPress,
}: {
  previous?: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const action = previous ? 'previous' : 'next';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={translate(`analytics.calendar.${action}`)}
      accessibilityState={{ disabled }}
      disabled={disabled}
      style={styles.monthArrow}
      onPress={onPress}
      testID={`analytics.calendar.${action}`}
    >
      <Icon
        name={previous ? 'back' : 'chevronRight'}
        size="sm"
        tone={disabled ? 'muted' : 'action'}
      />
    </Pressable>
  );
}

/** A month view over the last 12 weeks, opening the existing day-history route. */
export function ActivityCalendar({
  days,
  onDay,
}: {
  days: DayActivity[];
  onDay: (day: string) => void;
}) {
  const { width } = useWindowDimensions();
  const [selectedMonth, setSelectedMonth] = useState<string>();
  if (!days.length) return null;

  const today = days[days.length - 1].day;
  const earliest = firstOfMonth(days[0].day);
  const latest = firstOfMonth(today);
  const requested = selectedMonth ? firstOfMonth(selectedMonth) : latest;
  const month = requested < earliest || requested > latest ? latest : requested;
  const year = month.getFullYear();
  const index = month.getMonth();
  const leading = (month.getDay() + 6) % 7;
  const count = new Date(year, index + 1, 0).getDate();
  const byDate = new Map(days.map(day => [day.day, day]));
  const narrow = width < 386;
  const grid = (
    <View style={[styles.calendarGrid, narrow && styles.narrowCalendar]}>
      <View style={styles.calendarWeek}>
        {weekdays.map(key => (
          <View
            key={key}
            style={styles.calendarCell}
            accessible={false}
            importantForAccessibility="no"
          >
            <Text
              variant="caption"
              align="center"
              tone="secondary"
              t18n={`analytics.calendar.${key}`}
            />
          </View>
        ))}
      </View>
      {Array.from({ length: Math.ceil((leading + count) / 7) }, (_, week) => (
        <View key={week} style={styles.calendarWeek}>
          {weekdays.map((weekday, column) => {
            const number = week * 7 + column - leading + 1;
            if (number < 1 || number > count)
              return <View key={weekday} style={styles.calendarCell} />;
            const date = new Date(year, index, number);
            const key = dayKey(date);
            const day = byDate.get(key);
            const active = !!day && (day.durationMs >= 60000 || day.events > 0);
            const isToday = key === today;
            return (
              <Pressable
                key={weekday}
                disabled={!day}
                accessible={!!day}
                accessibilityRole="button"
                accessibilityLabel={`${
                  isToday ? translate('analytics.calendar.today') + ', ' : ''
                }${fullDay.format(date)}, ${translate(
                  active ? 'analytics.activeDay' : 'analytics.noActivity',
                )}`}
                onPress={() => onDay(key)}
                testID={day ? `analytics.heatmap.${key}` : undefined}
                style={styles.calendarCell}
              >
                <View
                  style={[
                    styles.dayBadge,
                    active && styles.dayActive,
                    isToday && styles.dayToday,
                  ]}
                >
                  <Text
                    variant="label"
                    tone={active ? 'onSelected' : day ? 'primary' : 'disabled'}
                  >
                    {number}
                  </Text>
                  {active && <View style={styles.dayDot} />}
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );

  return (
    <View style={styles.calendar} testID="analytics.calendar">
      <View style={styles.calendarHeading}>
        <Text
          variant="sectionTitle"
          t18n="analytics.calendar.title"
          accessibilityRole="header"
        />
        <Text variant="caption" tone="secondary" t18n="analytics.heatmap" />
      </View>
      <View style={styles.monthControls}>
        <MonthArrow
          previous
          disabled={month <= earliest}
          onPress={() => setSelectedMonth(dayKey(new Date(year, index - 1, 1)))}
        />
        <Text
          variant="label"
          align="center"
          accessibilityLiveRegion="polite"
          testID="analytics.calendar.month"
        >
          {monthAndYear.format(month)}
        </Text>
        <MonthArrow
          disabled={month >= latest}
          onPress={() => setSelectedMonth(dayKey(new Date(year, index + 1, 1)))}
        />
      </View>
      {narrow ? (
        <ScrollView
          horizontal
          contentContainerStyle={styles.calendarScrollContent}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustsScrollIndicatorInsets={false}
        >
          {grid}
        </ScrollView>
      ) : (
        grid
      )}
      <View style={styles.calendarLegend}>
        <View style={styles.legendItem}>
          <View style={styles.dayDot} />
          <Text t18n="analytics.activeDay" variant="caption" tone="secondary" />
        </View>
        <View style={styles.legendItem}>
          <View style={styles.todaySample} />
          <Text
            t18n="analytics.calendar.today"
            variant="caption"
            tone="secondary"
          />
        </View>
      </View>
    </View>
  );
}
