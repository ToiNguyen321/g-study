import { View } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import {
  useLearningSettings,
  supportedLocales,
} from './learning-settings-hook';
import { styles } from './styles';

export function LearningSettingsScreen() {
  const { profile, languageProfile } = useLocalWorkspace();
  return <LearningSettingsForm key={`${profile.id}:${languageProfile.id}`} />;
}

function LearningSettingsForm() {
  const model = useLearningSettings();
  const busy = model.operation !== null;

  return (
    <>
      <Header
        titleKey="settings.learning.preferences"
        onBack={model.back}
        testID="settings.study.header"
      />
      <ScreenWrapper
        scroll
        keyboardAware
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="settings.study.screen"
        footer={
          <Block gap="sm">
            {model.saved && (
              <Text
                t18n="settings.learning.saved"
                tone="success"
                accessibilityLiveRegion="polite"
                testID="settings.learning.saved"
              />
            )}
            {model.saveError && (
              <Text
                t18n="settings.learning.saveError"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <Button
              t18n="settings.learning.saveReviewSettings"
              loading={model.operation === 'learning'}
              disabled={!model.dirty || busy}
              onPress={model.saveLearning}
              testID="settings.learning.save"
            />
          </Block>
        }
      >
        <Block gap="lg">
          <Card>
            <Block gap="md">
              <Input
                labelKey="settings.learning.dailyGoal"
                placeholderKey="settings.learning.goalPlaceholder"
                value={model.goal}
                onChangeText={model.setGoal}
                keyboardType="number-pad"
                errorKey={
                  model.goalError ? 'settings.learning.goalError' : undefined
                }
                disabled={busy}
                testID="settings.learning.goal"
              />
              <Text
                t18n="settings.learning.goalHint"
                tone="secondary"
                variant="caption"
              />
              <Text t18n="settings.learning.locale" variant="label" />
              <View style={styles.chips}>
                {supportedLocales.map(locale => (
                  <Button
                    key={locale}
                    t18n={
                      locale === 'en-US'
                        ? 'settings.learning.usEnglish'
                        : 'settings.learning.ukEnglish'
                    }
                    selected={model.locale === locale}
                    variant={model.locale === locale ? 'secondary' : 'outline'}
                    disabled={busy}
                    onPress={() => model.setLocale(locale)}
                    testID={`settings.learning.locale.${locale}`}
                  />
                ))}
              </View>
            </Block>
          </Card>
          <Card>
            <Block gap="sm">
              <Text
                t18n="settings.learning.autoSaveHighlights"
                variant="sectionTitle"
                accessibilityRole="header"
              />
              <Text
                t18n="settings.learning.autoSaveHighlightsDescription"
                tone="secondary"
                variant="bodySmall"
              />
              <Text
                t18n="settings.learning.appliesImmediately"
                tone="secondary"
                variant="caption"
              />
              <View style={styles.chips}>
                {([true, false] as const).map(enabled => (
                  <Button
                    key={String(enabled)}
                    t18n={
                      enabled
                        ? 'settings.learning.autoSaveOn'
                        : 'settings.learning.autoSaveOff'
                    }
                    selected={model.autoSaveEnabled === enabled}
                    variant={
                      model.autoSaveEnabled === enabled
                        ? 'secondary'
                        : 'outline'
                    }
                    disabled={busy}
                    onPress={() => model.selectAutoSave(enabled)}
                    testID={`settings.learning.autoSaveHighlights.${
                      enabled ? 'on' : 'off'
                    }`}
                  />
                ))}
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
        </Block>
      </ScreenWrapper>
    </>
  );
}
