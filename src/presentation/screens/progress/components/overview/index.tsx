import { useWindowDimensions, View } from 'react-native';
import { styles } from '../../styles';
import { isGeminiAvailable } from '@/app/feature-flags';
import { styles as meterStyles } from '@/presentation/features/analytics/styles';
import type {
  AnalyticsSummary,
  StudyActivity,
  StudyInsight,
} from '@/domain/analytics/analytics';
import { studyInsights, activityShares } from '@/domain/analytics/analytics';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { StudyTimeChart } from '../study-chart';
import { ActivityCalendar } from '../study-chart/activity-calendar';

function formatActivityMinutes(
  summary: AnalyticsSummary,
  activity: StudyActivity,
) {
  const duration =
    summary.skills.find(skill => skill.activity === activity)?.durationMs ?? 0;
  return duration < 60000
    ? translate('analytics.underMinute')
    : `${Math.floor(duration / 60000)} ${translate('analytics.minutes')}`;
}

function insightDescription({ key, count, total }: StudyInsight) {
  const message =
    count === 1 && (key === 'due' || key === 'freeDue')
      ? (`${key}Single` as const)
      : key;
  const description = translate(`analytics.insight.${message}`).replace(
    '{count}',
    String(count),
  );
  return total === undefined
    ? description
    : description.replace('{total}', String(total));
}

/** Presents measured time, activity days and bounded offline insights. Historical gaps stay explicit. */
export function ProgressOverview({
  summary,
  onDay,
  onAnalyze,
  onReview,
  onPractice,
  onMistakes,
}: {
  summary: AnalyticsSummary;
  onDay: (day: string) => void;
  onAnalyze: () => void;
  onReview: () => void;
  onPractice: () => void;
  onMistakes: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const stats = [
    ['analytics.durationTitle', summary.totalDurationMs],
    ['progress.activeDays', summary.activeDays],
    ['analytics.newWords', summary.newWords],
    ['progress.submittedAttempts', summary.submitted],
  ] as const;
  return (
    <Block gap="lg">
      <View style={[styles.grid, fontScale > 1.4 && styles.singleColumn]}>
        {stats.map(([key, value]) => (
          <View
            key={key}
            style={[styles.stat, fontScale > 1.4 && styles.fullStat]}
          >
            <Card>
              <Block gap="sm">
                <Text t18n={key} variant="label" tone="secondary" />
                <Text variant="display" testID={`progress.overview.${key}`}>
                  {key === 'analytics.durationTitle'
                    ? value > 0 && value < 60000
                      ? translate('analytics.underMinuteCompact')
                      : `${Math.floor(value / 60000)} ${translate(
                          'analytics.minutes',
                        )}`
                    : value}
                </Text>
              </Block>
            </Card>
          </View>
        ))}
      </View>
      <Card>
        <Block gap="sm">
          <Text variant="sectionTitle" t18n="analytics.studyConsistency" />
          <Text>{`${translate('analytics.streak')} ${
            summary.currentStreak
          } · ${translate('analytics.longest')} ${
            summary.longestStreak
          }`}</Text>
          {summary.goalDays !== null && summary.fullTrackingDays > 0 && (
            <>
              <Text>{`${translate('analytics.goalDays')} ${summary.goalDays}/${
                summary.fullTrackingDays
              }`}</Text>
              <Text
                t18n="analytics.goalHistoryHint"
                variant="caption"
                tone="secondary"
              />
            </>
          )}
          {summary.previousDurationMs !== null && (
            <Text tone="secondary" variant="caption">
              {`${translate('analytics.previousPeriod')} ${Math.floor(
                summary.previousDurationMs / 60000,
              )} ${translate('analytics.minutes')}`}
            </Text>
          )}
        </Block>
      </Card>
      <StudyTimeChart
        key={summary.range}
        days={summary.days}
        range={summary.range}
        goalMinutes={summary.preferences.dailyMinutes}
        onDay={onDay}
      />
      <ActivityCalendar days={summary.heatmap} onDay={onDay} />
      {summary.totalDurationMs > 0 && (
        <Card>
          <Block gap="md">
            <Text t18n="analytics.distribution" variant="sectionTitle" />
            {activityShares(summary.skills)
              .filter(share => (share.percentage ?? 0) > 0)
              .map(share => (
                <Block key={share.activity} gap="xs">
                  <Text>{`${translate(
                    `analytics.activity.${share.activity}`,
                  )} · ${formatActivityMinutes(summary, share.activity)}${
                    share.percentage === null ? '' : ` · ${share.percentage}%`
                  }`}</Text>
                  {share.percentage !== null && (
                    <View style={meterStyles.track}>
                      <View
                        style={[
                          meterStyles.fill,
                          { width: `${share.percentage}%` },
                        ]}
                      />
                    </View>
                  )}
                </Block>
              ))}
          </Block>
        </Card>
      )}
      <Text t18n="analytics.insights" variant="sectionTitle" />
      {studyInsights(summary).map(insight => (
        <Card key={insight.key}>
          <Block gap="sm">
            <Text testID={`progress.insight.${insight.key}`}>
              {insightDescription(insight)}
            </Text>
            <Button
              t18n={
                insight.target === 'review'
                  ? 'analytics.insight.openReview'
                  : insight.target === 'mistakes'
                  ? 'mistakes.open'
                  : 'practice.title'
              }
              variant="outline"
              onPress={
                insight.target === 'review'
                  ? onReview
                  : insight.target === 'mistakes'
                  ? onMistakes
                  : onPractice
              }
            />
          </Block>
        </Card>
      ))}
      {isGeminiAvailable() && (
        <Card>
          <Block gap="sm">
            <Text t18n="studyReport.title" variant="sectionTitle" />
            <Text
              t18n="studyReport.entryDescription"
              tone="secondary"
              variant="bodySmall"
            />
            <Button
              t18n="studyReport.open"
              variant="outline"
              onPress={onAnalyze}
              testID="studyReport.open"
            />
          </Block>
        </Card>
      )}
    </Block>
  );
}
