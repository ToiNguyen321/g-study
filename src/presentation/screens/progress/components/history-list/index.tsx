import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type {
  AnalyticsHistoryItem,
  AnalyticsRange,
  AnalyticsHistoryFilter,
  StudyActivity,
} from '@/domain/analytics/analytics';
import { dayKey } from '@/domain/analytics/analytics';
import type { AnalyticsRepository } from '@/domain/analytics/repository';
import { translate } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import {
  ProgressFilterPicker,
  ProgressPeriodPicker,
  progressDateLabel,
} from '../filter-picker';
import { styles } from '../../styles';

const activityIcons: Record<StudyActivity, IconName> = {
  reading: 'bookOpen',
  listening: 'volume',
  dictation: 'volume',
  speaking: 'practice',
  translation: 'practice',
  review: 'flashcard',
};

const historyActivities: readonly (AnalyticsHistoryFilter | null)[] = [
  null,
  'reading',
  'listeningAndDictation',
  'dictation',
  'speaking',
  'translation',
  'review',
];

function activityLabel(value: AnalyticsHistoryFilter | null) {
  if (value === null) return translate('analytics.historyAll');
  if (value === 'listeningAndDictation')
    return translate('analytics.activity.listening');
  return translate(`analytics.activity.${value}`);
}

const activityChoices = historyActivities.map(value => ({
  value,
  label: activityLabel(value),
  testID: `analytics.history.filter.${value ?? 'all'}`,
}));

function HistorySeparator() {
  return <View style={styles.separator} />;
}

const timeFormatter = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
});

function HistoryRow({
  item,
  onPress,
}: {
  item: AnalyticsHistoryItem;
  onPress?: () => void;
}) {
  const title = item.title || activityLabel(item.activity);
  const isExercise =
    item.activity === 'dictation' ||
    item.activity === 'translation' ||
    item.activity === 'speaking';
  const detail = item.attemptId
    ? 'analytics.history.attempt'
    : 'analytics.history.session';
  const time = timeFormatter.format(new Date(item.at));
  const duration =
    item.durationMs === null
      ? translate('analytics.unmeasured')
      : item.durationMs < 60000
      ? translate('analytics.underMinute')
      : `${Math.floor(item.durationMs / 60000)} ${translate(
          'analytics.minutes',
        )}`;
  const content = (
    <>
      <View style={styles.historyIcon}>
        <Icon name={activityIcons[item.activity]} size="sm" tone="onSelected" />
      </View>
      <View style={styles.historyCopy}>
        <Text variant="label">{title}</Text>
        <View style={styles.historyMeta}>
          {item.title && (
            <Text variant="caption" tone="secondary">
              {activityLabel(item.activity)}
            </Text>
          )}
          <Text variant="caption" tone="secondary">
            {isExercise ? `${translate(detail)} · ` : ''}
            {time} · {duration}
          </Text>
        </View>
      </View>
      {onPress && <Icon name="chevronRight" size="xs" tone="secondary" />}
    </>
  );
  return onPress ? (
    <Pressable
      style={styles.historyRow}
      accessibilityRole="button"
      onPress={onPress}
    >
      {content}
    </Pressable>
  ) : (
    <View style={styles.historyRow}>{content}</View>
  );
}

/** Each route filter set owns one cursor and one native, full-width scroll viewport. */
export function StudyHistory({
  repository,
  activity,
  day,
  range,
  onClear,
  onClearDay,
  onActivityChange,
}: {
  repository: AnalyticsRepository;
  activity: AnalyticsHistoryFilter | null;
  day: string | null;
  range: AnalyticsRange;
  onClear: () => void;
  onClearDay: () => void;
  onActivityChange: (value: AnalyticsHistoryFilter | null) => void;
}) {
  const navigation = useNavigation();
  const [items, setItems] = useState<AnalyticsHistoryItem[]>([]);
  const [cursor, setCursor] = useState<{ at: string; id: string } | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>(
    'loading',
  );
  const [more, setMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const retry = () => {
    setStatus('loading');
    setRevision(revision + 1);
  };

  useEffect(() => {
    let active = true;
    repository.history(cursor, activity, day, range).then(
      rows => {
        if (!active) return;
        setItems(previous => (cursor ? [...previous, ...rows] : rows));
        setMore(rows.length === 30);
        setStatus('ready');
      },
      () => {
        if (active) setStatus('error');
      },
    );
    return () => {
      active = false;
    };
  }, [repository, cursor, activity, day, range, revision]);

  const filtered = day !== null || activity !== null;
  const error = (
    <ErrorState
      titleKey="analytics.historyLoadError"
      onRetry={retry}
      variant={items.length ? 'banner' : 'card'}
      retryTestID="analytics.history.retry"
    />
  );

  function openItem(item: AnalyticsHistoryItem) {
    if (item.attemptId) {
      navigation.navigate('PracticeResult', { attemptId: item.attemptId });
    } else if (item.activity === 'reading' && item.materialId && item.source) {
      navigation.navigate('Reader', {
        materialId: item.materialId,
        source: item.source,
      });
    }
  }

  return (
    <FlatList
      style={styles.fill}
      contentContainerStyle={[screenStyles.column, styles.listContent]}
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustsScrollIndicatorInsets={false}
      testID="progress.history.screen"
      ItemSeparatorComponent={HistorySeparator}
      data={items}
      keyExtractor={i => `${i.attemptId ? 'attempt' : 'segment'}:${i.id}`}
      ListHeaderComponent={
        <View style={[styles.filters, styles.listHeader]}>
          <ProgressPeriodPicker day={day} onClearDay={onClearDay} />
          <ProgressFilterPicker
            titleKey="analytics.historyActivity"
            icon="filter"
            label={activityLabel(activity)}
            value={activity}
            choices={activityChoices}
            onChange={onActivityChange}
            testID="analytics.history.filter.open"
          />
        </View>
      }
      ListEmptyComponent={
        status === 'loading' ? (
          <Loading variant="skeleton" />
        ) : status === 'error' ? (
          error
        ) : (
          <EmptyState
            titleKey={
              filtered ? 'analytics.historyNoMatch' : 'progress.emptyHistory'
            }
            descriptionKey={
              filtered ? undefined : 'analytics.historyEmptyDescription'
            }
            action={
              filtered
                ? { labelKey: 'analytics.clearFilter', onPress: onClear }
                : undefined
            }
          />
        )
      }
      renderItem={({ item, index }) => {
        const date = dayKey(new Date(item.at));
        const startsDay =
          index === 0 || dayKey(new Date(items[index - 1].at)) !== date;
        const canOpen =
          item.attemptId ||
          (item.activity === 'reading' && item.materialId && item.source);
        return (
          <View
            style={styles.historyGroup}
            testID={`progress.history.${item.id}`}
          >
            {startsDay && (
              <Text variant="label" tone="secondary" accessibilityRole="header">
                {progressDateLabel(date)}
              </Text>
            )}
            <HistoryRow
              item={item}
              onPress={canOpen ? () => openItem(item) : undefined}
            />
          </View>
        );
      }}
      ListFooterComponentStyle={styles.listFooter}
      ListFooterComponent={
        items.length && status === 'error' ? (
          error
        ) : more ? (
          <Button
            t18n="analytics.more"
            loading={status === 'loading'}
            variant="outline"
            onPress={() => {
              const last = items[items.length - 1];
              if (!last) return;
              setStatus('loading');
              setCursor({ at: last.at, id: last.id });
            }}
          />
        ) : undefined
      }
    />
  );
}
