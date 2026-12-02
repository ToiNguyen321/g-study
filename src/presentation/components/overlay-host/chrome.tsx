import { View } from 'react-native';

import type { TranslationKey } from '@/locales/i18n';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

export function OverlayChrome({
  titleKey,
  dismiss,
  testID,
}: {
  titleKey?: TranslationKey;
  dismiss: () => void;
  testID: string;
}) {
  return (
    <View style={styles.controls}>
      {titleKey !== undefined && (
        <View style={styles.title}>
          <Text
            t18n={titleKey}
            variant="sectionTitle"
            accessibilityRole="header"
          />
        </View>
      )}
      <View style={styles.closeOnly}>
        <IconButton
          icon="close"
          labelKey="common.dismiss"
          onPress={dismiss}
          testID={testID}
        />
      </View>
    </View>
  );
}
