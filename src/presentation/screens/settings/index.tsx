import { Pressable, View } from 'react-native';

import { themeModes } from '@/domain/entities/local-profile/theme-mode';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { GeminiSettings } from './components/gemini-settings';
import { appearanceLabels, useSettingsViewModel } from './hook';
import { styles } from './styles';

export function SettingsScreen() {
  const { preference, systemAppearanceKey } = useSettingsViewModel();

  return (
    <ScreenWrapper
      scroll
      safeAreaEdges={['left', 'right']}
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
        <GeminiSettings />
      </Block>
    </ScreenWrapper>
  );
}
