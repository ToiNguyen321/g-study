import { Pressable, View } from 'react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { studyActivity } from '@/di/study-activity';
import type { AnalyticsHomeSummary } from '@/domain/analytics/analytics';
import { dayKey } from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Card } from '@/presentation/components/card';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { Button } from '@/presentation/components/button';
import { useAnalytics } from './use-analytics';
import { styles } from './styles';

type LoadState = {
  source: ReturnType<typeof useAnalytics>;
  revision: number;
  summary?: AnalyticsHomeSummary;
  loading: boolean;
  readFailed?: boolean;
  timePending?: boolean;
};

/** A failed checkpoint never hides statistics already saved in the database. */
export function StudyGoalCard() {
  const repository = useAnalytics();
  const navigation = useNavigation();
  const [state, setState] = useState<LoadState>();
  const [revision, setRevision] = useState(0);
  const current =
    state?.source === repository && state.revision === revision
      ? state
      : undefined;

  useFocusEffect(
    useCallback(() => {
      let active = true;
      async function load() {
        let timePending = false;
        try {
          await studyActivity.flush();
        } catch {
          timePending = true;
        }
        if (!active) return;
        try {
          const summary = await repository.home();
          if (active)
            setState({
              source: repository,
              revision,
              summary,
              timePending,
              loading: false,
            });
        } catch {
          if (active) {
            setState(previous => ({
              source: repository,
              revision,
              summary:
                previous?.source === repository ? previous.summary : undefined,
              timePending,
              readFailed: true,
              loading: false,
            }));
          }
        }
      }
      setState(previous => ({
        source: repository,
        revision,
        summary: previous?.source === repository ? previous.summary : undefined,
        loading: true,
      }));
      load();
      return () => {
        active = false;
      };
    }, [repository, revision]),
  );

  const result = current?.summary;
  const todayKey = dayKey(new Date());
  const duration =
    result?.week.find(day => day.day === todayKey)?.durationMs ?? 0;
  const goal = result?.preferences.dailyMinutes;
  const minutes = Math.floor(duration / 60000);
  return (
    <Card testID="analytics.home.goal">
      <Block gap="sm">
        <Pressable
          onPress={() => navigation.navigate('Progress')}
          accessibilityRole="button"
          accessibilityLabel={translate('analytics.details')}
          style={styles.goalHeader}
          testID="analytics.home.progress"
        >
          <View style={styles.goalIcon}>
            <Icon name="progress" tone="onSelected" size="sm" />
          </View>
          <View style={styles.goalTitle}>
            <Text t18n="analytics.todayGoal" variant="sectionTitle" />
          </View>
          <Icon name="chevronRight" tone="secondary" size="sm" />
        </Pressable>
        {result ? (
          <Block gap="sm">
            <View style={styles.goalHeader}>
              <Text variant="cardTitle">
                {duration > 0 && minutes === 0
                  ? translate('analytics.underMinute')
                  : `${minutes} ${translate('analytics.minutes')}`}
              </Text>
              {goal != null && (
                <Text variant="caption" tone="secondary">
                  {`${translate('analytics.home.target')} ${goal} ${translate(
                    'analytics.minutes',
                  )}`}
                </Text>
              )}
            </View>
            {goal != null && (
              <View
                style={styles.track}
                accessibilityRole="progressbar"
                accessibilityValue={{
                  min: 0,
                  max: goal,
                  now: Math.min(goal, minutes),
                }}
              >
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.min(
                        100,
                        (duration / (goal * 60000)) * 100,
                      )}%`,
                    },
                  ]}
                />
              </View>
            )}
            <Text variant="caption" tone="secondary">{`${
              result.today.reviewedCards
            } ${translate('analytics.reviewedShort')} · ${
              result.today.newWords
            } ${translate('analytics.wordsShort')} · ${
              result.today.submitted
            } ${translate('analytics.attemptsShort')}`}</Text>
            <View style={styles.week}>
              {result.week.map(day => {
                const active = day.durationMs >= 60000 || day.events > 0;
                return (
                  <View
                    key={day.day}
                    style={[
                      styles.day,
                      active && styles.dayActive,
                      day.day === todayKey && styles.dayToday,
                    ]}
                    accessible
                    accessibilityLabel={`${day.day}, ${translate(
                      active ? 'analytics.activeDay' : 'analytics.noActivity',
                    )}`}
                  >
                    <Text
                      variant="caption"
                      tone={active ? 'onSelected' : 'secondary'}
                    >
                      {Number(day.day.slice(8))}
                    </Text>
                    {active && <View style={styles.dot} />}
                  </View>
                );
              })}
            </View>
          </Block>
        ) : current?.loading !== false ? (
          <Text t18n="analytics.loading" variant="caption" tone="secondary" />
        ) : null}
        {(current?.readFailed || current?.timePending) && (
          <View style={styles.goalNotice} testID="analytics.home.notice">
            <View style={styles.goalTitle}>
              <Text
                t18n={
                  current.readFailed
                    ? 'analytics.home.loadError'
                    : 'analytics.home.pending'
                }
                variant="bodySmall"
                tone="secondary"
                accessibilityLiveRegion="polite"
              />
            </View>
            <Button
              t18n="analytics.retry"
              variant="ghost"
              onPress={() => setRevision(revision + 1)}
              testID="analytics.home.retry"
            />
          </View>
        )}
      </Block>
    </Card>
  );
}
