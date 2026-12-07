import type { ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { isGeminiAvailable } from '@/app/feature-flags';
import { themeModes } from '@/domain/entities/local-profile/theme-mode';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { useStudyGoalPreference } from '@/presentation/features/analytics/goal-settings';
import { useLearningLevelSummary } from '@/presentation/features/learning/preferences-summary';
import { SettingsLink } from './components/settings-link';
import { OfflineResourceLinks } from './components/offline-resource-links';
import { AppInformationLinks } from './components/app-information';
import { WidgetSettings } from './components/widget-settings';
import { appearanceLabels, useSettingsViewModel } from './hook';
import { styles } from './styles';

function SettingsGroup({
  title,
  children,
  testID,
}: {
  title: TranslationKey;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <Card testID={testID}>
      <Block gap="sm">
        <Text t18n={title} variant="sectionTitle" accessibilityRole="header" />
        {children}
      </Block>
    </Card>
  );
}

function StudySettingsLinks({
  languageProfile,
  openStudyGoal,
  openLearningPreferences,
  openLearningLevel,
  openReminders,
}: Pick<
  ReturnType<typeof useSettingsViewModel>,
  | 'openStudyGoal'
  | 'openLearningPreferences'
  | 'openLearningLevel'
  | 'openReminders'
> & {
  languageProfile: NonNullable<
    ReturnType<typeof useSettingsViewModel>['languageProfile']
  >;
}) {
  const goal = useStudyGoalPreference();
  const level = useLearningLevelSummary();
  const minuteDescription = goal.failed
    ? translate('settings.summary.unavailable')
    : goal.minutes === undefined
    ? translate('settings.summary.loading')
    : goal.minutes === null
    ? translate('settings.minutes.off')
    : `${goal.minutes} ${translate('settings.minutes.perDay')}`;

  return (
    <SettingsGroup title="settings.learning.title">
      <SettingsLink
        title="analytics.dailyMinutes"
        descriptionText={minuteDescription}
        icon="progress"
        onPress={openStudyGoal}
        testID="settings.minutes.open"
      />
      <View style={styles.divider} />
      <SettingsLink
        title="settings.learning.preferences"
        descriptionText={`${languageProfile.dailyReviewGoal} ${translate(
          'settings.learning.cardsPerDay',
        )} · ${languageProfile.locale}`}
        icon="flashcard"
        onPress={openLearningPreferences}
        testID="settings.study.open"
      />
      <View style={styles.divider} />
      <SettingsLink
        title="learning.currentLevel"
        descriptionText={level}
        icon="bookOpen"
        onPress={openLearningLevel}
        testID="settings.learning.level"
      />
      <View style={styles.divider} />
      <SettingsLink
        title="reminders.title"
        description="reminders.settingsDescription"
        icon="repeat"
        onPress={openReminders}
        testID="settings.reminders"
      />
    </SettingsGroup>
  );
}

/** The root tab summarizes settings and links to focused editing screens. */
export function SettingsScreen() {
  const model = useSettingsViewModel();
  const { preference, systemAppearanceKey } = model;
  const { width, fontScale } = useWindowDimensions();
  const stackAppearance = width < 360 || fontScale >= 1.4;

  return (
    <>
      <Header titleKey="settings.title" testID="settings.header" />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right']}
        testID="settings.screen.root"
      >
        <Block gap="lg">
          {model.languageProfile && (
            <>
              <StudySettingsLinks
                languageProfile={model.languageProfile}
                openStudyGoal={model.openStudyGoal}
                openLearningPreferences={model.openLearningPreferences}
                openLearningLevel={model.openLearningLevel}
                openReminders={model.openReminders}
              />
              <SettingsGroup
                title="settings.offline.title"
                testID="settings.tools"
              >
                <OfflineResourceLinks
                  openOfflineAudio={model.openOfflineAudio}
                  openOfflineDictionary={model.openOfflineDictionary}
                  openLearningContent={model.openLearningContent}
                  models={
                    model.offlineTranslationAvailable
                      ? [
                          {
                            title: 'offlineTranslation.title',
                            description: 'offlineTranslation.localDescription',
                            icon: 'bookOpen',
                            onPress: model.openOfflineTranslation,
                            testID: 'settings.translation.offline',
                            capability: {
                              enabledInBuild: true,
                              supportedOnDevice: true,
                              resource: 'missing',
                            },
                          },
                        ]
                      : []
                  }
                />
                {model.pronunciationAvailable && (
                  <SettingsLink
                    title="pronunciation.modelsTitle"
                    description="pronunciation.modelsDescription"
                    icon="bookOpen"
                    onPress={model.openOfflinePronunciation}
                    testID="settings.pronunciation.offline"
                  />
                )}
              </SettingsGroup>
              {isGeminiAvailable() && (
                <SettingsGroup title="settings.ai.title" testID="settings.ai">
                  <SettingsLink
                    title="settings.gemini.title"
                    descriptionText={model.geminiDescription}
                    icon="sparkles"
                    onPress={model.openGemini}
                    testID="settings.gemini.open"
                  />
                </SettingsGroup>
              )}
            </>
          )}
          <Card>
            <Block gap="md">
              <Text
                t18n="settings.appearance"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              {preference?.mode === 'system' || preference === undefined ? (
                <Text
                  t18n={systemAppearanceKey}
                  variant="bodySmall"
                  tone="secondary"
                />
              ) : null}
              {preference && (
                <View
                  style={[
                    styles.appearanceOptions,
                    stackAppearance && styles.appearanceStack,
                  ]}
                >
                  {themeModes.map(mode => {
                    const checked = preference.mode === mode;
                    const label = appearanceLabels[mode];
                    return (
                      <Pressable
                        key={mode}
                        accessibilityRole="radio"
                        accessibilityLabel={translate(label)}
                        accessibilityState={{
                          checked,
                          disabled: preference.saving,
                        }}
                        disabled={preference.saving}
                        onPress={() => preference.selectMode(mode)}
                        testID={`settings.appearance.option.${mode}`}
                        style={({ pressed }) => [
                          styles.option,
                          stackAppearance && styles.stackedOption,
                          checked && styles.selected,
                          pressed && !checked && styles.pressed,
                        ]}
                      >
                        <Icon
                          name={
                            mode === 'system'
                              ? 'appearanceSystem'
                              : mode === 'light'
                              ? 'sun'
                              : 'moon'
                          }
                          size="md"
                          tone={checked ? 'onSelected' : 'secondary'}
                        />
                        {checked && (
                          <View style={styles.checkmark}>
                            <Icon name="check" size="xs" tone="action" />
                          </View>
                        )}
                        <Text
                          t18n={label}
                          align="center"
                          variant="label"
                          tone={checked ? 'onSelected' : 'primary'}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              )}
              {preference?.failed && (
                <Text
                  t18n="settings.appearance.saveError"
                  tone="error"
                  accessibilityLiveRegion="polite"
                />
              )}
            </Block>
          </Card>

          {model.widgetPrivacy && (
            <WidgetSettings
              privacy={model.widgetPrivacy}
              saving={model.savingWidget}
              error={model.widgetError}
              onSelectLiveActivity={model.selectLiveActivity}
              onSelectLockContent={enabled =>
                model.selectLockContent(enabled, false)
              }
              onConfirmLockContent={() => model.selectLockContent(true, true)}
            />
          )}
          {model.hasWorkspace && (
            <SettingsGroup title="settings.data.title">
              <SettingsLink
                title="settings.data.backup"
                description="settings.data.description"
                icon="backup"
                onPress={model.openBackup}
                testID="settings.data.backup"
              />
            </SettingsGroup>
          )}
          <AppInformationLinks />
        </Block>
      </ScreenWrapper>
    </>
  );
}
