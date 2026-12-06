import { LearningRecommendation } from '@/presentation/features/learning/recommendation';
import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { EmptyState } from '@/presentation/components/empty-state';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { dashboardErrorKey } from '@/presentation/utils/dashboard-error';

import { useHomeViewModel } from './hook';
import { styles } from './styles';

const practiceTypeKeys = {
  translation: 'mistakes.source.translation',
  dictation: 'mistakes.source.dictation',
  speaking: 'mistakes.source.speaking',
} as const satisfies Record<string, TranslationKey>;

const practiceTypeIcons = {
  translation: 'translate',
  dictation: 'listening',
  speaking: 'microphone',
} as const satisfies Record<string, IconName>;

export function HomeScreen() {
  const model = useHomeViewModel();
  const { summary, error } = model;

  const readingPercent = summary?.continueReading
    ? Math.min(
        100,
        Math.round(
          (summary.continueReading.sentenceNumber /
            Math.max(1, summary.continueReading.totalSentences)) *
            100,
        ),
      )
    : 0;

  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
      testID="home.screen.root"
    >
      {model.result === null && !summary ? (
        <Loading variant="skeleton" testID="home.loading" />
      ) : error && !summary ? (
        <ErrorState
          titleKey={dashboardErrorKey(error)}
          descriptionKey={
            model.retryExhausted ? 'state.retryLimit' : 'state.loadDescription'
          }
          onRetry={model.refresh}
          retrying={model.loading}
          retryDisabled={!model.canRetry}
          testID="home.error"
        />
      ) : (
        summary && (
          <Block gap="xl">
            {model.loading && <Loading testID="home.refreshing" />}
            {error && (
              <ErrorState
                variant="banner"
                titleKey="state.cachedTitle"
                descriptionKey={
                  model.retryExhausted
                    ? 'state.retryLimit'
                    : 'state.cachedDescription'
                }
                onRetry={model.refresh}
                retrying={model.loading}
                retryDisabled={!model.canRetry}
                testID="home.cachedError"
              />
            )}
            <Block gap="md">
              <Text t18n="home.welcome" variant="sectionTitle" />
              <View style={styles.metrics}>
                <View style={styles.metricCard}>
                  <Card testID="today.metric.due">
                    <Block gap="xs">
                      <View style={styles.metricTop}>
                        <Text
                          t18n="today.dueCount"
                          variant="label"
                          tone="secondary"
                        />
                        <View style={styles.iconBadge}>
                          <Icon name="flashcard" size="xs" tone="onSelected" />
                        </View>
                      </View>
                      <Text variant="display" testID="today.due.value">
                        {String(summary.dueCardsCount)}
                      </Text>
                    </Block>
                  </Card>
                </View>
                <View style={styles.metricCard}>
                  <Card testID="today.metric.active">
                    <Block gap="xs">
                      <View style={styles.metricTop}>
                        <Text
                          t18n="today.activeWords"
                          variant="label"
                          tone="secondary"
                        />
                        <View style={styles.iconBadge}>
                          <Icon name="vocabulary" size="xs" tone="onSelected" />
                        </View>
                      </View>
                      <Text variant="display" testID="today.active.value">
                        {String(summary.activeVocabularyCount)}
                      </Text>
                    </Block>
                  </Card>
                </View>
              </View>
            </Block>

            <Block gap="sm">
              <Text
                t18n="today.continue"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              {summary.continueReading ? (
                <Card testID="today.continue.card">
                  <Block gap="md">
                    <Block gap="xs">
                      <Text variant="cardTitle" numberOfLines={2}>
                        {summary.continueReading.materialTitle}
                      </Text>
                      <Text tone="secondary" variant="bodySmall">{`${translate(
                        'reader.sentence',
                      )} ${summary.continueReading.sentenceNumber}/${
                        summary.continueReading.totalSentences
                      }`}</Text>
                    </Block>
                    <View
                      style={styles.progressTrack}
                      importantForAccessibility="no"
                    >
                      <View style={styles.progressFill(readingPercent)} />
                    </View>
                    <Button
                      t18n="today.resume"
                      icon={<Icon name="bookOpen" size="sm" tone="onPrimary" />}
                      onPress={model.resumeReading}
                      testID="today.resume"
                    />
                  </Block>
                </Card>
              ) : (
                <Block gap="sm">
                  <EmptyState
                    titleKey="today.emptyMaterial"
                    descriptionKey="today.emptyDescription"
                    testID="today.empty"
                  />
                  {model.sampleError && (
                    <Text t18n="onboarding.error" tone="error" />
                  )}
                  <Button
                    t18n="onboarding.try"
                    onPress={() => {
                      void model.openSample();
                    }}
                    loading={model.sampleBusy}
                    testID="today.sample"
                  />
                  <Button
                    t18n="today.addReading"
                    variant="outline"
                    onPress={model.addFirstMaterial}
                    testID="today.addReading"
                  />
                  <Button
                    t18n="import.title"
                    variant="outline"
                    onPress={model.openImport}
                    testID="today.import"
                  />
                </Block>
              )}
            </Block>

            <LearningRecommendation />
            <Block gap="sm">
              <Text
                t18n="today.quickActions"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <View style={styles.actionsGrid}>
                <View style={styles.quickActionCell}>
                  <Button
                    t18n="practice.mode.translation"
                    variant="outline"
                    icon={<Icon name="translate" size="sm" tone="action" />}
                    onPress={model.openTranslation}
                    testID="today.quick.translation"
                  />
                </View>
                <View style={styles.quickActionCell}>
                  <Button
                    t18n="practice.mode.listening"
                    variant="outline"
                    icon={<Icon name="listening" size="sm" tone="action" />}
                    onPress={model.openListening}
                    testID="today.quick.listening"
                  />
                </View>
                <View style={styles.quickActionCell}>
                  <Button
                    t18n="practice.mode.speaking"
                    variant="outline"
                    icon={<Icon name="microphone" size="sm" tone="action" />}
                    onPress={model.openSpeaking}
                    testID="today.quick.speaking"
                  />
                </View>
                <View style={styles.quickActionCell}>
                  <Button
                    t18n="practice.mode.review"
                    variant="outline"
                    icon={<Icon name="flashcard" size="sm" tone="action" />}
                    onPress={model.openReview}
                    testID="today.quick.review"
                  />
                </View>
              </View>
            </Block>

            <Block gap="sm">
              <Text
                t18n="today.recent"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              {summary.recentAttempts.length === 0 ? (
                <Text t18n="today.recentEmpty" tone="secondary" />
              ) : (
                summary.recentAttempts.map(item => {
                  const rowLabel = `${translate(
                    practiceTypeKeys[item.type],
                  )} · ${item.materialTitle} · ${new Date(
                    item.updatedAt,
                  ).toLocaleDateString('vi-VN')}`;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={rowLabel}
                      onPress={() => model.openAttempt(item.id)}
                      style={styles.recentRow}
                      testID={`today.recent.${item.id}`}
                    >
                      <View style={styles.iconBadge}>
                        <Icon
                          name={practiceTypeIcons[item.type] ?? 'bookOpen'}
                          size="xs"
                          tone="onSelected"
                        />
                      </View>
                      <View style={styles.recentMeta}>
                        <Text variant="cardTitle" numberOfLines={1}>
                          {item.materialTitle}
                        </Text>
                        <Text
                          variant="caption"
                          tone="secondary"
                          numberOfLines={1}
                        >
                          {`${translate(
                            practiceTypeKeys[item.type],
                          )} · ${new Date(item.updatedAt).toLocaleDateString(
                            'vi-VN',
                          )}`}
                        </Text>
                      </View>
                      <Icon name="chevronRight" size="xs" tone="muted" />
                    </Pressable>
                  );
                })
              )}
            </Block>
          </Block>
        )
      )}
    </ScreenWrapper>
  );
}
