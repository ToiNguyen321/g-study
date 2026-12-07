import { useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { AnalyticsRange } from '@/domain/analytics/analytics';
import type { StudyReportInput } from '@/domain/analytics/study-report';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { ErrorState } from '@/presentation/components/error-state';
import { Header } from '@/presentation/components/header';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { studyAiErrorKey } from '@/presentation/utils/study-ai-error';
import { useStudyInsights } from './hook';

function rangeText(range: AnalyticsRange) {
  return range === 'all'
    ? translate('analytics.allTime')
    : `${range} ${translate('analytics.days')}`;
}

function PreviewCard({ input }: { input: StudyReportInput }) {
  const { activity, vocabulary } = input;
  const submitted = input.skills.reduce(
    (total, item) => total + item.submitted,
    0,
  );
  return (
    <Card testID="studyReport.preview">
      <Block gap="md">
        <Text
          t18n="studyReport.preview"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        <Text t18n="studyReport.consent" tone="secondary" variant="bodySmall" />
        <Text t18n="studyReport.privacy" tone="secondary" variant="bodySmall" />
        <Block gap="xs">
          <Text variant="label" t18n="analytics.durationTitle" />
          <Text variant="bodySmall" tone="secondary">
            {`${
              activity.totalMinutes === null
                ? translate('analytics.unmeasured')
                : `${activity.totalMinutes} ${translate('analytics.minutes')}`
            } · ${translate('progress.activeDays')} ${activity.activeDays}`}
          </Text>
        </Block>
        <Block gap="xs">
          <Text variant="label" t18n="analytics.tab.vocabulary" />
          <Text variant="bodySmall" tone="secondary">
            {`${translate('analytics.newWords')} ${
              vocabulary.newWords
            } · ${translate('analytics.dueNow')} ${vocabulary.dueNow}`}
          </Text>
          <Text variant="bodySmall" tone="secondary">
            {`${translate('analytics.scheduled')} ${
              vocabulary.scheduledRatings
            } · ${translate('analytics.free')} ${vocabulary.freeRatings}`}
          </Text>
        </Block>
        <Block gap="xs">
          <Text variant="label" t18n="analytics.tab.skills" />
          <Text variant="bodySmall" tone="secondary">{`${translate(
            'progress.submittedAttempts',
          )} ${submitted}`}</Text>
        </Block>
        <Text
          t18n="studyReport.otherMetrics"
          variant="caption"
          tone="secondary"
        />
      </Block>
    </Card>
  );
}

function StudyInsightsContent({ range }: { range: AnalyticsRange }) {
  const navigation = useNavigation();
  const model = useStudyInsights(range);
  return (
    <>
      <Header
        titleKey="studyReport.title"
        onBack={navigation.goBack}
        testID="studyReport.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="studyReport.screen"
        footer={
          <Block gap="sm">
            <Button
              t18n={model.report ? 'studyReport.sendAgain' : 'studyReport.send'}
              disabled={!model.preview || model.readFailed || model.loading}
              loading={model.sending}
              onPress={model.analyze}
              testID="studyReport.send"
            />
            {model.sending && (
              <Button
                t18n="common.cancel"
                variant="ghost"
                onPress={model.cancel}
                testID="studyReport.cancel"
              />
            )}
          </Block>
        }
      >
        <Block gap="lg">
          <Text variant="label" tone="secondary">
            {rangeText(range)}
          </Text>
          {model.loading && <Loading />}
          {model.readFailed && (
            <ErrorState
              titleKey="analytics.summaryError"
              onRetry={model.refresh}
              retryTestID="studyReport.refresh"
            />
          )}
          {model.changed && (
            <Text t18n="studyReport.changed" accessibilityLiveRegion="polite" />
          )}
          {model.failure && (
            <ErrorState
              titleKey={
                model.failure === 'notConfigured'
                  ? 'studyReport.noKey'
                  : studyAiErrorKey(model.failure)
              }
              primaryAction={
                model.failure === 'notConfigured'
                  ? {
                      labelKey: 'settings.gemini.title',
                      onPress: () => navigation.navigate('GeminiSettings'),
                      testID: 'studyReport.settings',
                    }
                  : undefined
              }
              testID="studyReport.error"
            />
          )}
          {model.report && (
            <Card testID="studyReport.result">
              <Block gap="md">
                <Text
                  t18n="studyReport.result"
                  variant="sectionTitle"
                  accessibilityRole="header"
                />
                {model.stale && (
                  <Text
                    t18n="studyReport.stale"
                    tone="warning"
                    accessibilityLiveRegion="polite"
                  />
                )}
                <Text variant="caption" tone="secondary">
                  {`${translate('studyReport.snapshotTime')} ${new Date(
                    model.report.snapshotAt,
                  ).toLocaleString('vi-VN')} · ${
                    model.report.metadata.model
                  } · ${model.report.metadata.promptVersion} / v${
                    model.report.metadata.schemaVersion
                  }`}
                </Text>
                <Text>{model.report.report.summary}</Text>
                {model.report.report.observations.map((item, index) => (
                  <Text key={index}>{item.text}</Text>
                ))}
                {model.report.report.actions.length > 0 && (
                  <Block gap="sm">
                    <Text t18n="studyReport.actions" variant="label" />
                    {model.report.report.actions.map((item, index) => (
                      <Block key={index} gap="xs">
                        <Text variant="label">{`${translate(
                          `analytics.activity.${item.activityType}`,
                        )} · ${item.minutes} ${translate(
                          'analytics.minutes',
                        )}`}</Text>
                        <Text variant="bodySmall" tone="secondary">
                          {item.reason}
                        </Text>
                      </Block>
                    ))}
                  </Block>
                )}
                {model.report.report.limitations.map((item, index) => (
                  <Text key={index} variant="caption" tone="secondary">
                    {item}
                  </Text>
                ))}
              </Block>
            </Card>
          )}
          {model.preview && <PreviewCard input={model.preview.input} />}
        </Block>
      </ScreenWrapper>
    </>
  );
}

export function StudyInsightsScreen({
  route,
}: StaticScreenProps<{ range: AnalyticsRange }>) {
  const { profile, languageProfile } = useLocalWorkspace();
  return (
    <StudyInsightsContent
      key={`${profile.id}:${languageProfile.id}:${route.params.range}`}
      range={route.params.range}
    />
  );
}
