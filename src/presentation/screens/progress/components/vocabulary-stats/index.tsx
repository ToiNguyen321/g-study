import { View } from 'react-native';
import type { AnalyticsSummary } from '@/domain/analytics/analytics';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { styles } from '../../styles';

function StatisticRow({
  label,
  value,
}: {
  label: TranslationKey;
  value: number | string;
}) {
  return (
    <View style={styles.statisticRow}>
      <View style={styles.filterText}>
        <Text t18n={label} tone="secondary" />
      </View>
      <Text variant="label">{value}</Text>
    </View>
  );
}

/** Snapshot and period counts have separate headings, with actions near their source. */
export function VocabularyStatistics({
  summary,
  onReview,
  onStats,
}: {
  summary: AnalyticsSummary;
  onReview: () => void;
  onStats: () => void;
}) {
  const total = Object.values(summary.ratings).reduce((a, b) => a + b, 0);
  return (
    <Block gap="lg">
      <Card>
        <Block gap="md">
          <Text variant="sectionTitle" t18n="analytics.vocabularySnapshot" />
          <StatisticRow
            label="progress.activeWords"
            value={summary.activeWords}
          />
          <StatisticRow label="analytics.dueNow" value={summary.dueNow} />
          {(['new', 'learning', 'familiar', 'mastered'] as const).map(key => (
            <StatisticRow
              key={key}
              label={`vocabulary.status.${key}`}
              value={summary.vocabularyStatus[key]}
            />
          ))}
          <Button t18n="review.title" onPress={onReview} />
        </Block>
      </Card>
      <Card>
        <Block gap="md">
          <Text variant="sectionTitle" t18n="analytics.vocabularyPeriod" />
          <StatisticRow label="analytics.newWords" value={summary.newWords} />
          <StatisticRow
            label="analytics.scheduled"
            value={summary.scheduledRatings}
          />
          <StatisticRow
            label="analytics.uniqueCards"
            value={summary.uniqueScheduledCards}
          />
          <StatisticRow label="analytics.free" value={summary.freeRatings} />
          <StatisticRow
            label="analytics.uniqueFreeCards"
            value={summary.uniqueFreeCards}
          />
          {total === 0 ? (
            <Text
              t18n="analytics.noRatings"
              variant="caption"
              tone="secondary"
            />
          ) : (
            <>
              {summary.scheduledRatings > 0 && (
                <StatisticRow
                  label="analytics.goodEasyScheduled"
                  value={`${summary.goodEasyByMode.scheduled}/${summary.scheduledRatings}`}
                />
              )}
              {summary.freeRatings > 0 && (
                <StatisticRow
                  label="analytics.goodEasyFree"
                  value={`${summary.goodEasyByMode.free}/${summary.freeRatings}`}
                />
              )}
              <Text
                t18n="analytics.selfRated"
                variant="caption"
                tone="secondary"
              />
              {(['again', 'hard', 'good', 'easy'] as const).map(key => (
                <StatisticRow
                  key={key}
                  label={`review.rating.${key}`}
                  value={summary.ratings[key]}
                />
              ))}
            </>
          )}
          <Button
            t18n="review.mode.stats"
            variant="outline"
            onPress={onStats}
            testID="analytics.vocabulary.reviewStats"
          />
        </Block>
      </Card>
    </Block>
  );
}
