import { View } from 'react-native';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { StudyPreview } from './components/study-preview';
import { useOnboardingViewModel } from './hook';
import { styles } from './styles';

/** Optional welcome screen; its visual refresh preserves T19's sample/skip persistence and navigation. */
export function OnboardingScreen() {
  const model = useOnboardingViewModel();
  return (
    <ScreenWrapper
      scroll
      testID="onboarding.screen"
      footer={
        <View style={styles.footer}>
          {model.error && (
            <Text
              t18n="onboarding.error"
              tone="error"
              accessibilityRole="alert"
            />
          )}
          <Button
            t18n="onboarding.try"
            onPress={() => {
              void model.finish(true);
            }}
            loading={model.busy}
            icon={<Icon name="chevronRight" size="sm" tone="onPrimary" />}
            testID="onboarding.try"
          />
          <Button
            t18n="onboarding.skip"
            variant="outline"
            onPress={() => {
              void model.finish(false);
            }}
            disabled={model.busy}
            testID="onboarding.skip"
          />
        </View>
      }
    >
      <View style={styles.content}>
        <View style={styles.brand}>
          <View style={styles.brandMark}>
            <Icon name="bookOpen" tone="action" />
          </View>
          <Block gap="xs">
            <Text variant="sectionTitle">GStudy</Text>
            <Text
              t18n="onboarding.eyebrow"
              variant="caption"
              tone="secondary"
            />
          </Block>
        </View>
        <View style={styles.headline}>
          <Text
            t18n="onboarding.headline"
            variant="display"
            accessibilityRole="header"
          />
          <Text t18n="onboarding.subheading" tone="secondary" />
        </View>
        <StudyPreview />
        <View style={styles.privacy}>
          <Icon name="check" tone="action" size="sm" />
          <Text
            t18n="onboarding.noAccount"
            variant="bodySmall"
            tone="secondary"
          />
        </View>
      </View>
    </ScreenWrapper>
  );
}
