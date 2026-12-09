import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './startup-toast-styles';

/** One accessible notification target. The shared host owns the separate dismiss action and five-second lifetime; full copy remains available in the inbox. */
export function StartupUpdateToast({
  title,
  message,
  icon = 'bell',
  onOpen,
}: {
  title: string;
  message: string;
  icon?: IconName;
  onOpen: () => void;
}) {
  return (
    <View testID="updates.startup.toast">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${message}. ${translate(
          'updates.view',
        )}`}
        onPress={onOpen}
        testID="updates.startup.open"
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.badge}>
          <Icon name={icon} tone="onSelected" size="sm" />
        </View>
        <View style={styles.copy}>
          <Text
            variant="label"
            numberOfLines={2}
            testID="updates.startup.title"
          >
            {title}
          </Text>
          <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
            {message}
          </Text>
          <View style={styles.action}>
            <Text t18n="updates.view" variant="label" tone="action" />
            <Icon name="chevronRight" size="xs" tone="action" />
          </View>
        </View>
      </Pressable>
    </View>
  );
}
