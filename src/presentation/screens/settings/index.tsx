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

import { GeminiSettings } from './components/gemini-settings';
import {
  appearanceLabels,
  supportedLocales,
  supportedVoices,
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
                  <View style={styles.chips}>
                    {supportedVoices.map(voice => (
                      <Button
                        key={voice}
                        t18n={`sampleAudio.voice.${voice}`}
                        selected={model.voice === voice}
                        variant={
                          model.voice === voice ? 'secondary' : 'outline'
                        }
                        disabled={model.savingLearning}
                        onPress={() => model.setVoice(voice)}
                        testID={`settings.learning.voice.${voice}`}
                      />
                    ))}
                  </View>
                  <Button
                    t18n="settings.learning.save"
                    loading={model.savingLearning}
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
                </Block>
              </Card>

              <GeminiSettings />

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
