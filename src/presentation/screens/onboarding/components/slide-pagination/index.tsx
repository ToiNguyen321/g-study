import { View } from 'react-native';
import { translate } from '@/locales/i18n';
import { onboardingSlides, slideCount } from '../../slides';
import { styles } from '../../styles';

/** Pagination sits directly under the copy, separate from fixed navigation actions. */
export function SlidePagination({
  page,
  move,
}: {
  page: number;
  move: (delta: number) => void;
}) {
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={translate('onboarding.pagination')
        .replace('{current}', String(page + 1))
        .replace('{total}', String(slideCount))}
      accessibilityValue={{ min: 1, max: slideCount, now: page + 1 }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={event =>
        move(event.nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      style={styles.dots}
      testID="onboarding.pagination"
    >
      {onboardingSlides.map((slide, index) => (
        <View
          key={slide.id}
          style={[styles.dot, index === page && styles.activeDot]}
        />
      ))}
    </View>
  );
}
