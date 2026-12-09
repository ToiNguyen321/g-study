import { Pressable, View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { styles } from '../../styles';
/** Secondary destinations stay list rows; the check action remains the screen's primary CTA. */
export function UpdateDestination({
  title,
  icon,
  onPress,
  testID,
}: {
  title: TranslationKey;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={translate(title)}
      onPress={onPress}
      style={styles.destination}
      testID={testID}
    >
      <Icon name={icon} tone="action" />
      <View style={styles.copy}>
        <Text t18n={title} variant="label" />
      </View>
      <Icon name="chevronRight" size="xs" tone="muted" />
    </Pressable>
  );
}
