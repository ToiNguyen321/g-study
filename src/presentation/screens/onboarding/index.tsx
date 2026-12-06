import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';

import { useOnboardingViewModel } from './hook';

/** Presents the optional first lesson without setup requirements. */
export function OnboardingScreen() {
  const model = useOnboardingViewModel();
  return (
    <ScreenWrapper scroll testID="onboarding.screen">
      <Block gap="xl">
        <Text
          t18n="onboarding.title"
          variant="display"
          accessibilityRole="header"
        />
        <Text t18n="onboarding.description" />
        <Text t18n="onboarding.description2" tone="secondary" />
        {model.error && <Text t18n="onboarding.error" tone="error" />}
        <Button
          t18n="onboarding.try"
          onPress={() => {
            void model.finish(true);
          }}
          loading={model.busy}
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
      </Block>
    </ScreenWrapper>
  );
}
