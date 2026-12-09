import { Button } from '@/presentation/components/button';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import type { ComponentRef } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, ScrollView, View } from 'react-native';
import { SlideFooter } from './components/slide-footer';
import { ResourcePreparation } from './components/resource-preparation';
import { SlidePagination } from './components/slide-pagination';
import { StudyPreview } from './components/study-preview';
import { useOnboardingViewModel } from './hook';
import { onboardingSlides } from './slides';
import { styles } from './styles';
import { useOnboardingSlides } from './use-slides';

/** Optional slides compose static previews around the existing completion flow. */
export function OnboardingScreen() {
  const model = useOnboardingViewModel();
  const [preparing, setPreparing] = useState(false);
  const slide = useOnboardingSlides(model.busy, () => {
    model.finish(false);
  });
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    // Each new slide starts at its illustration even after scrolling enlarged text.
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [slide.page]);
  const copy = onboardingSlides[slide.page];
  if (preparing)
    return (
      <ResourcePreparation
        back={() => setPreparing(false)}
        finish={() => model.finish(true)}
        finishing={model.busy}
        error={model.error}
      />
    );
  return (
    <ScreenWrapper
      padding="none"
      testID="onboarding.screen"
      footer={
        <SlideFooter
          page={slide.page}
          busy={model.busy}
          error={model.error}
          move={slide.move}
          finish={async () => {
            setPreparing(true);
          }}
        />
      }
    >
      <View style={styles.content}>
        <View style={styles.header}>
          <Text variant="screenTitle">GStudy English.</Text>
          <Button
            t18n="onboarding.skip"
            variant="ghost"
            onPress={() => {
              model.finish(false);
            }}
            disabled={model.busy}
            testID="onboarding.skip"
          />
        </View>
        <ScrollView
          ref={scroll}
          style={styles.viewport}
          contentContainerStyle={styles.scrollContent}
          testID="onboarding.slide.scroll"
        >
          <Animated.View
            {...slide.gestures}
            style={[
              styles.slide,
              {
                opacity: slide.opacity,
                transform: [{ translateX: slide.translateX }],
              },
            ]}
            testID="onboarding.slide"
          >
            <StudyPreview page={slide.page} />
            <View style={styles.copy}>
              <Text
                t18n={copy.title}
                variant="display"
                align="center"
                accessibilityRole="header"
                accessibilityLiveRegion="polite"
                testID="onboarding.slide.title"
              />
              <Text t18n={copy.body} tone="secondary" align="center" />
              <SlidePagination page={slide.page} move={slide.move} />
            </View>
          </Animated.View>
        </ScrollView>
      </View>
    </ScreenWrapper>
  );
}
