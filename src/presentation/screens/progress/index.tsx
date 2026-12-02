import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { dashboardErrorKey } from '@/presentation/utils/dashboard-error';

import { useProgressViewModel } from './hook';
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

export function ProgressScreen() {
  const model = useProgressViewModel();
  const { summary, error } = model;

  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
      testID="progress.screen.root"
    >
      {model.result === null ? (
        <Loading testID="progress.loading" />
      ) : error ? (
        <ErrorState
          titleKey={dashboardErrorKey(error)}
          onRetry={model.refresh}
          testID="progress.error"
        />
      ) : (
        summary && (
          <Block gap="xl">
            <Text t18n="progress.language" variant="sectionTitle" />
            <View style={styles.grid}>
              <View style={styles.stat}>
                <Card>
                  <Block gap="xs">
                    <View style={styles.statTop}>
                      <Text
                        t18n="progress.activeWords"
                        variant="label"
                        tone="secondary"
                      />
                      <View style={styles.iconBadge}>
                        <Icon name="vocabulary" size="xs" tone="onSelected" />
                      </View>
                    </View>
                    <Text variant="display" testID="progress.value.words">
                      {String(summary.activeVocabularyCount)}
                    </Text>
                  </Block>
                </Card>
              </View>
              <View style={styles.stat}>
                <Card>
                  <Block gap="xs">
                    <View style={styles.statTop}>
                      <Text
                        t18n="progress.reviewLogs"
                        variant="label"
                        tone="secondary"
                      />
                      <View style={styles.iconBadge}>
                        <Icon name="flashcard" size="xs" tone="onSelected" />
                      </View>
                    </View>
                    <Text variant="display" testID="progress.value.reviews">
                      {String(summary.reviewLogsCount)}
                    </Text>
                  </Block>
                </Card>
              </View>
              <View style={styles.stat}>
                <Card>
                  <Block gap="xs">
                    <View style={styles.statTop}>
                      <Text
                        t18n="progress.submittedAttempts"
                        variant="label"
                        tone="secondary"
                      />
                      <View style={styles.iconBadge}>
                        <Icon name="check" size="xs" tone="onSelected" />
                      </View>
                    </View>
                    <Text variant="display" testID="progress.value.attempts">
                      {String(summary.submittedAttemptsCount)}
                    </Text>
                  </Block>
                </Card>
              </View>
              <View style={styles.stat}>
                <Card>
                  <Block gap="xs">
                    <View style={styles.statTop}>
                      <Text
                        t18n="progress.activeDays"
                        variant="label"
                        tone="secondary"
                      />
                      <View style={styles.iconBadge}>
                        <Icon name="progress" size="xs" tone="onSelected" />
                      </View>
                    </View>
                    <Text variant="display" testID="progress.value.days">
                      {String(summary.activeLocalDaysCount)}
                    </Text>
                  </Block>
                </Card>
              </View>
            </View>

            <Button
              t18n="mistakes.open"
              variant="outline"
              icon={<Icon name="mistakes" size="sm" tone="action" />}
              onPress={model.openMistakes}
              testID="progress.mistakes"
            />

            <Block gap="sm">
              <Text
                t18n="progress.history"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              {summary.recentAttempts.length === 0 ? (
                <Text t18n="progress.emptyHistory" tone="secondary" />
              ) : (
                summary.recentAttempts.map(item => {
                  const label = `${translate(practiceTypeKeys[item.type])} · ${
                    item.materialTitle
                  } · ${new Date(item.updatedAt).toLocaleDateString('vi-VN')}`;
                  return (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      onPress={() => model.openAttempt(item.id)}
                      style={styles.historyRow}
                      testID={`progress.history.${item.id}`}
                    >
                      <View style={styles.iconBadge}>
                        <Icon
                          name={practiceTypeIcons[item.type] ?? 'bookOpen'}
                          size="xs"
                          tone="onSelected"
                        />
                      </View>
                      <View style={styles.historyMeta}>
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
