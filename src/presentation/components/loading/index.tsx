import { useUnistyles } from 'react-native-unistyles';
import { ActivityIndicator, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Shows inline progress with a translated label. It leaves surrounding controls interactive. */
export function Loading({
  labelKey = 'common.loading',
  testID,
  variant = 'inline',
}: {
  labelKey?: TranslationKey;
  testID?: string;
  variant?: 'inline' | 'skeleton';
}) {
  const { theme } = useUnistyles();

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={translate(labelKey)}
      accessibilityState={{ busy: true }}
      style={styles.loading}
      testID={testID}
    >
      {variant === 'skeleton' && (
        <View
          style={styles.skeleton}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <View style={styles.skeletonHeading} />
          <View style={styles.skeletonLine} />
          <View style={styles.skeletonLine} />
          <View style={styles.skeletonCard} />
        </View>
      )}
      <ActivityIndicator
        accessible={false}
        color={theme.colors.action.primary}
      />
      <Text t18n={labelKey} tone="secondary" />
    </View>
  );
}
