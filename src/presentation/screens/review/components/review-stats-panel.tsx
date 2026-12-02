import { View } from 'react-native';

import type { ReviewDeckStats } from '@/domain/entities/review/review';
import { translate, type TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from '../styles';
import { ForgettingCurveChart } from './forgetting-curve-chart';

type CurvePoint = { day: number; retentionPercent: number };

type AssessmentResult = {
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  tone: 'success' | 'onSelected' | 'primary' | 'secondary';
  badgeStyle:
    | typeof styles.assessmentExcellent
    | typeof styles.assessmentGood
    | typeof styles.assessmentWarning
    | typeof styles.assessmentEmpty;
};

function evaluateDeck(stats: ReviewDeckStats): AssessmentResult {
  if (stats.totalReviews === 0) {
    return {
      titleKey: 'review.assessment.emptyTitle',
      bodyKey: 'review.assessment.emptyBody',
      tone: 'secondary',
      badgeStyle: styles.assessmentEmpty,
    };
  }
  const recallOk = (stats.retentionRate ?? 0) >= 85;
  const retentionOk = stats.avgRetentionPercent >= 85;
  if (recallOk && retentionOk && stats.atRiskCount === 0) {
    return {
      titleKey: 'review.assessment.excellentTitle',
      bodyKey: 'review.assessment.excellentBody',
      tone: 'success',
      badgeStyle: styles.assessmentExcellent,
    };
  }
  if ((stats.retentionRate ?? 0) >= 70 && stats.avgRetentionPercent >= 75) {
    return {
      titleKey: 'review.assessment.goodTitle',
      bodyKey: 'review.assessment.goodBody',
      tone: 'onSelected',
      badgeStyle: styles.assessmentGood,
    };
  }
  return {
    titleKey: 'review.assessment.attentionTitle',
    bodyKey: 'review.assessment.attentionBody',
    tone: 'primary',
    badgeStyle: styles.assessmentWarning,
  };
}

export function ReviewStatsPanel({
  stats,
  curvePoints,
  onStartStudy,
}: {
  stats: ReviewDeckStats;
  curvePoints: CurvePoint[];
  onStartStudy?: () => void;
}) {
  const assessment = evaluateDeck(stats);
  const total = Math.max(1, stats.totalCount);
  const shortTermCount = Math.max(
    0,
    stats.learningCount - stats.newCount - stats.reviewingCount,
  );
  const newPct = (stats.newCount / total) * 100;
  const shortPct = (shortTermCount / total) * 100;
  const reviewingPct = (stats.reviewingCount / total) * 100;
  const masteredPct = (stats.masteredCount / total) * 100;
  const dayUnit = translate('review.interval.days');

  return (
    <Block gap="md" testID="review.stats.panel">
      <Card testID="review.assessment.card">
        <Block gap="sm">
          <Text
            t18n="review.assessment.title"
            variant="label"
            tone="secondary"
          />
          <View style={[styles.assessmentBadge, assessment.badgeStyle]}>
            <Text
              t18n={assessment.titleKey}
              variant="label"
              tone={assessment.tone}
            />
          </View>
          <Text
            t18n={assessment.bodyKey}
            variant="bodySmall"
            tone="secondary"
          />

          <View style={styles.statsMetricsGrid}>
            <View style={styles.statsMetricTile}>
              <Text
                t18n="review.stats.retentionNow"
                variant="caption"
                tone="secondary"
              />
              <Text variant="sectionTitle" testID="review.stats.avgRetention">
                {`${stats.avgRetentionPercent}%`}
              </Text>
            </View>
            <View style={styles.statsMetricTile}>
              <Text
                t18n="review.stats.recallAccuracy"
                variant="caption"
                tone="secondary"
              />
              <Text variant="sectionTitle" testID="review.stats.recallRate">
                {stats.retentionRate !== null
                  ? `${stats.retentionRate}%`
                  : translate('review.stats.noData')}
              </Text>
            </View>
            <View style={styles.statsMetricTile}>
              <Text
                t18n="review.stats.avgStability"
                variant="caption"
                tone="secondary"
              />
              <Text variant="sectionTitle">
                {`${stats.avgStabilityDays} ${dayUnit}`}
              </Text>
            </View>
            <View style={styles.statsMetricTile}>
              <Text
                t18n="review.stats.atRisk"
                variant="caption"
                tone="secondary"
              />
              <Text
                variant="sectionTitle"
                tone={stats.atRiskCount > 0 ? 'error' : 'success'}
              >
                {`${stats.atRiskCount} ${translate('review.cardCount')}`}
              </Text>
            </View>
          </View>
        </Block>
      </Card>

      <Card>
        <Block gap="sm">
          <Text t18n="review.curve.title" variant="cardTitle" />
          <Text
            t18n="review.curve.subtitle"
            variant="caption"
            tone="secondary"
          />
          <ForgettingCurveChart
            points={curvePoints}
            testID="review.ebbinghaus.chart"
          />
        </Block>
      </Card>

      <Card>
        <Block gap="md">
          <Text t18n="review.stats.distribution" variant="cardTitle" />
          <View style={styles.stageBarTrack}>
            <View style={styles.stageBarSegmentNew(newPct)} />
            <View style={styles.stageBarSegmentLearning(shortPct)} />
            <View style={styles.stageBarSegmentReviewing(reviewingPct)} />
            <View style={styles.stageBarSegmentMastered(masteredPct)} />
          </View>
          <View style={styles.stageLegendGrid}>
            <View style={styles.stageLegendItem}>
              <View style={styles.stageLegendLeft}>
                <View style={[styles.statDot, styles.stageDotNew]} />
                <Text
                  t18n="review.stats.new"
                  variant="caption"
                  tone="secondary"
                />
              </View>
              <Text variant="label">{String(stats.newCount)}</Text>
            </View>
            <View style={styles.stageLegendItem}>
              <View style={styles.stageLegendLeft}>
                <View style={[styles.statDot, styles.stageDotLearning]} />
                <Text
                  t18n="review.stats.shortTerm"
                  variant="caption"
                  tone="secondary"
                />
              </View>
              <Text variant="label">{String(shortTermCount)}</Text>
            </View>
            <View style={styles.stageLegendItem}>
              <View style={styles.stageLegendLeft}>
                <View style={[styles.statDot, styles.stageDotReviewing]} />
                <Text
                  t18n="review.stats.reviewing"
                  variant="caption"
                  tone="secondary"
                />
              </View>
              <Text variant="label">{String(stats.reviewingCount)}</Text>
            </View>
            <View style={styles.stageLegendItem}>
              <View style={styles.stageLegendLeft}>
                <View style={[styles.statDot, styles.stageDotMastered]} />
                <Text
                  t18n="review.stats.mastered"
                  variant="caption"
                  tone="secondary"
                />
              </View>
              <Text variant="label">{String(stats.masteredCount)}</Text>
            </View>
          </View>

          <Block gap="xs">
            <Text
              t18n="review.stats.history"
              variant="label"
              tone="secondary"
            />
            <View style={styles.historyRow}>
              <View style={styles.historyPill}>
                <Text
                  t18n="review.rating.again"
                  variant="caption"
                  tone="error"
                />
                <Text variant="label">{String(stats.againCount)}</Text>
              </View>
              <View style={styles.historyPill}>
                <Text
                  t18n="review.rating.hard"
                  variant="caption"
                  tone="primary"
                />
                <Text variant="label">{String(stats.hardCount)}</Text>
              </View>
              <View style={styles.historyPill}>
                <Text
                  t18n="review.rating.good"
                  variant="caption"
                  tone="action"
                />
                <Text variant="label">{String(stats.goodCount)}</Text>
              </View>
              <View style={styles.historyPill}>
                <Text
                  t18n="review.rating.easy"
                  variant="caption"
                  tone="success"
                />
                <Text variant="label">{String(stats.easyCount)}</Text>
              </View>
            </View>
          </Block>
        </Block>
      </Card>

      {onStartStudy && stats.dueCount > 0 && (
        <Button
          t18n="review.stats.startNow"
          icon={<Icon name="flashcard" size="sm" tone="onPrimary" />}
          onPress={onStartStudy}
          testID="review.stats.startNow"
        />
      )}
    </Block>
  );
}
