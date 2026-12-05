import { Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';

import { themeModes } from '@/domain/entities/local-profile/theme-mode';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { GeminiVoicePicker } from '@/presentation/components/gemini-voice-picker';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { GeminiSettings } from './components/gemini-settings';
import { WidgetSettings } from './components/widget-settings';
import {
  appearanceLabels,
  supportedLocales,
  useSettingsViewModel,
} from './hook';
import { styles } from './styles';

export function SettingsScreen() {
  const model = useSettingsViewModel();
  const navigation = useNavigation();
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
        <Block gap="xl">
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
                <Block gap="xs">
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
                        <View
                          style={[
                            styles.indicator,
                            checked && styles.selectedIndicator,
                          ]}
                          importantForAccessibility="no-hide-descendants"
                          accessibilityElementsHidden
                        >
                          {checked && <View style={styles.indicatorDot} />}
                        </View>
                        <Text
                          t18n={label}
                          variant="label"
                          tone={checked ? 'onSelected' : 'primary'}
                        />
                      </Pressable>
                    );
                  })}
                </Block>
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
                <Block gap="sm">
                  <Text t18n="settings.uiLanguage" variant="sectionTitle" />
                  {(['vi', 'en'] as const).map(locale => (
                    <Button
                      key={locale}
                      text={locale === 'vi' ? 'Tiếng Việt' : 'English'}
                      variant={
                        model.uiLocale === locale ? 'secondary' : 'outline'
                      }
                      selected={model.uiLocale === locale}
                      onPress={() => model.selectUiLocale(locale)}
                      testID={`settings.uiLocale.${locale}`}
                    />
                  ))}
                  {model.uiLocaleError && (
                    <Text t18n="settings.uiLanguageError" tone="error" />
                  )}
                </Block>
              </Card>
              <Card>
                <Block gap="sm">
                  <Text
                    t18n="settings.primaryLanguage"
                    variant="sectionTitle"
                  />
                  <Text t18n="settings.primaryDescription" tone="secondary" />
                  {(['vi', 'en'] as const).map(language => (
                    <Button
                      key={language}
                      text={language === 'vi' ? 'Tiếng Việt' : 'English'}
                      selected={model.primaryLanguage === language}
                      variant={
                        model.primaryLanguage === language
                          ? 'secondary'
                          : 'outline'
                      }
                      onPress={() => model.selectPrimaryLanguage(language)}
                      testID={`settings.primary.${language}`}
                    />
                  ))}
                  {model.primaryError && (
                    <Text t18n="settings.primaryError" tone="error" />
                  )}
                </Block>
              </Card>
              <Card>
                <Button
                  t18n="profiles.title"
                  variant="outline"
                  onPress={() => navigation.navigate('MyLanguages')}
                  testID="settings.profiles"
                />
              </Card>
              <Card>
                <Button
                  t18n="setup.title"
                  variant="outline"
                  onPress={() => navigation.navigate('LearningSetup')}
                  testID="settings.learningSetup"
                />
              </Card>
              <Card>
                <Block gap="md">
                  <Text
                    t18n="settings.learning.title"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <Text t18n="settings.learning.profile" tone="secondary" />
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
                  <Text t18n="settings.learning.voice" variant="label" />
                  <GeminiVoicePicker
                    voice={model.voice}
                    onSelect={model.setVoice}
                    disabled={model.savingLearning}
                    testIDPrefix="settings.learning.voice"
                  />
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

              <GeminiSettings />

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
                <Button
                  t18n="offlineTts.settings"
                  variant="outline"
                  icon={<Icon name="volume" size="sm" tone="action" />}
                  onPress={model.openOfflineAudio}
                  testID="settings.audio.offline"
                />
              </Card>

              <Card>
                <Block gap="md">
                  <Text
                    t18n="settings.data.title"
                    variant="sectionTitle"
                    accessibilityRole="header"
                  />
                  <Button
                    t18n="settings.data.backup"
                    variant="outline"
                    icon={<Icon name="backup" size="sm" tone="action" />}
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
