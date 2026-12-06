import { LearningPreferencesSummary } from '@/presentation/features/learning/preferences-summary';
import { Pressable, View } from 'react-native';

import { themeModes } from '@/domain/entities/local-profile/theme-mode';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { SettingsLink } from './components/settings-link';
import { WidgetSettings } from './components/widget-settings';
import {
  appearanceLabels,
  supportedLocales,
  useSettingsViewModel,
} from './hook';
import { styles } from './styles';

export function SettingsScreen() {
  const model = useSettingsViewModel();
  const { preference, systemAppearanceKey } = model;

  return (
    <>
      <Header
        titleKey="settings.title"
        onBack={model.canGoBack ? model.goBack : undefined}
        testID="settings.header"
      />
      <ScreenWrapper
        scroll
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="settings.screen.root"
      >
        <Block gap="lg">
          {model.hasWorkspace && (
            <Card testID="settings.tools">
              <Block gap="sm">
                <Text
                  t18n="settings.tools.title"
                  variant="sectionTitle"
                  accessibilityRole="header"
                />
                <SettingsLink
                  title="offlineTts.settings"
                  description="settings.offline.audioDescription"
                  icon="volume"
                  onPress={model.openOfflineAudio}
                  testID="settings.audio.offline"
                />
                <View style={styles.divider} />
                <SettingsLink
                  title="settings.gemini.title"
                  descriptionText={model.geminiDescription}
                  icon="sparkles"
                  onPress={model.openGemini}
                  testID="settings.gemini.open"
                />
                <View style={styles.divider} />
                <SettingsLink
                  title="dictionary.title"
                  description="settings.offline.dictionaryDescription"
                  icon="bookOpen"
                  onPress={model.openOfflineDictionary}
                  testID="settings.dictionary.offline"
                />
              </Block>
            </Card>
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
                <View style={styles.appearanceOptions}>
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

          {model.hasWorkspace && (
            <>
              <Card>
                <Block gap="md">
                  <Text
                    t18n="settings.learning.title"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <Text t18n="settings.learning.profile" tone="secondary" />
                  <LearningPreferencesSummary />
                  <SettingsLink
                    title="reminders.title"
                    description="reminders.settingsDescription"
                    icon="repeat"
                    onPress={model.openReminders}
                    testID="settings.reminders"
                  />
                  <Button
                    t18n="learning.offlineContent"
                    variant="outline"
                    onPress={model.openLearningContent}
                    testID="settings.learning.content"
                  />
                  <Input
                    labelKey="settings.learning.dailyGoal"
                    value={model.goalInput}
                    onChangeText={model.setGoalInput}
                    keyboardType="number-pad"
                    errorKey={
                      model.goalError
                        ? 'settings.learning.goalError'
                        : undefined
                    }
                    disabled={model.savingLearning}
                    testID="settings.learning.goal"
                  />
                  <Text t18n="settings.learning.locale" variant="label" />
                  <View style={styles.chips}>
                    {supportedLocales.map(locale => (
                      <Button
                        key={locale}
                        text={locale}
                        selected={model.locale === locale}
                        variant={
                          model.locale === locale ? 'secondary' : 'outline'
                        }
                        disabled={model.savingLearning}
                        onPress={() => model.setLocale(locale)}
                        testID={`settings.learning.locale.${locale}`}
                      />
                    ))}
                  </View>
                  <Button
                    t18n="settings.learning.save"
                    loading={model.savingLearning}
                    disabled={model.savingAutoSave}
                    onPress={model.saveLearning}
                    testID="settings.learning.save"
                  />
                  {model.learningSaved && (
                    <Text
                      t18n="settings.learning.saved"
                      accessibilityLiveRegion="polite"
                      testID="settings.learning.saved"
                    />
                  )}
                  {model.learningSaveError && (
                    <Text
                      t18n="settings.learning.saveError"
                      tone="error"
                      accessibilityRole="alert"
                    />
                  )}
                  <Text
                    t18n="settings.learning.autoSaveHighlights"
                    variant="label"
                  />
                  <Text
                    t18n="settings.learning.autoSaveHighlightsDescription"
                    tone="secondary"
                    variant="bodySmall"
                  />
                  <View style={styles.chips}>
                    {([true, false] as const).map(enabled => {
                      const selected =
                        model.autoSaveHighlightedVocabulary === enabled;
                      return (
                        <Button
                          key={String(enabled)}
                          t18n={
                            enabled
                              ? 'settings.learning.autoSaveOn'
                              : 'settings.learning.autoSaveOff'
                          }
                          selected={selected}
                          variant={selected ? 'secondary' : 'outline'}
                          disabled={
                            model.savingAutoSave || model.savingLearning
                          }
                          onPress={() =>
                            model.selectAutoSaveHighlightedVocabulary(enabled)
                          }
                          testID={`settings.learning.autoSaveHighlights.${
                            enabled ? 'on' : 'off'
                          }`}
                        />
                      );
                    })}
                  </View>
                  {model.autoSaveError && (
                    <Text
                      t18n="settings.learning.autoSaveError"
                      tone="error"
                      accessibilityRole="alert"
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
                  onConfirmLockContent={() =>
                    model.selectLockContent(true, true)
                  }
                />
              )}

              <Card>
                <Block gap="md">
                  <Text
                    t18n="settings.data.title"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <SettingsLink
                    title="settings.data.backup"
                    description="settings.data.description"
                    icon="backup"
                    onPress={model.openBackup}
                    testID="settings.data.backup"
                  />
                </Block>
              </Card>
            </>
          )}
        </Block>
      </ScreenWrapper>
    </>
  );
}
