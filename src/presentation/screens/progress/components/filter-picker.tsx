import { Pressable, View } from 'react-native';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Block } from '@/presentation/components/block';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import type { AnalyticsRange } from '@/domain/analytics/analytics';
import { useProgressRange } from '../range';
import { styles } from '../styles';

export type FilterChoice<T> = { value: T; label: string; testID: string };

/** The current filter stays visible. The full list of choices opens on demand. */
export function ProgressFilterPicker<T>({
  titleKey,
  icon,
  label,
  value,
  choices,
  onChange,
  testID,
}: {
  titleKey: TranslationKey;
  icon: IconName;
  label: string;
  value: T;
  choices: readonly FilterChoice<T>[];
  onChange: (value: T) => void;
  testID: string;
}) {
  const { showPopup } = useOverlays();
  function open() {
    const popup = showPopup(
      <FilterOptions
        choices={choices}
        value={value}
        onPick={next => {
          onChange(next);
          popup.dismiss();
        }}
      />,
      { titleKey },
    );
  }

  return (
    <Pressable
      style={styles.filter}
      accessibilityRole="button"
      accessibilityLabel={`${translate(titleKey)}, ${label}`}
      testID={testID}
      onPress={open}
    >
      <Icon name={icon} size="sm" tone="action" />
      <View style={styles.filterText}>
        <Text variant="label">{label}</Text>
      </View>
    </Pressable>
  );
}

function FilterOptions<T>({
  choices,
  value,
  onPick,
}: {
  choices: readonly FilterChoice<T>[];
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <Block gap="xs">
      {choices.map(choice => {
        const selected = choice.value === value;
        return (
          <Pressable
            key={choice.testID}
            testID={choice.testID}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            style={[styles.option, selected && styles.selectedOption]}
            onPress={() => onPick(choice.value)}
          >
            <View style={styles.filterText}>
              <Text tone={selected ? 'onSelected' : 'primary'}>
                {choice.label}
              </Text>
            </View>
            {selected && <Icon name="check" size="sm" tone="onSelected" />}
          </Pressable>
        );
      })}
    </Block>
  );
}

function rangeLabel(range: AnalyticsRange) {
  return range === 'all'
    ? translate('analytics.allTime')
    : `${range} ${translate('analytics.days')}`;
}

export function ProgressPeriodPicker({
  day,
  onClearDay,
}: { day?: string | null; onClearDay?: () => void } = {}) {
  const { range, setRange } = useProgressRange();
  const choices = ([7, 30, 90, 'all'] as const).map(value => ({
    value,
    label: rangeLabel(value),
    testID: `analytics.range.${value}`,
  }));
  return (
    <ProgressFilterPicker<AnalyticsRange | null>
      titleKey="analytics.period"
      icon="progress"
      value={day ? null : range}
      label={day ? progressDateLabel(day) : rangeLabel(range)}
      choices={choices}
      onChange={value => {
        if (value === null) return;
        onClearDay?.();
        setRange(value);
      }}
      testID="analytics.range.open"
    />
  );
}

/** A local calendar date from a heatmap must not be parsed as UTC midnight. */
export function progressDateLabel(day: string) {
  const [year, month, date] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('vi-VN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(year, month - 1, date));
}
