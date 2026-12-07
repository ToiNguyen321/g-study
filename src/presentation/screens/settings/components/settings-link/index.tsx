import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** One settings destination with a descriptive label and a full-row touch target. */
export function SettingsLink({
  title,
  description,
  descriptionText,
  icon,
  onPress,
  testID,
}: {
  title: TranslationKey;
  description?: TranslationKey;
  descriptionText?: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  const detail = descriptionText ?? (description ? translate(description) : '');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        detail ? `${translate(title)}. ${detail}` : translate(title)
      }
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.icon}>
        <Icon name={icon} size="sm" tone="action" />
      </View>
      <View style={styles.content}>
        <Text t18n={title} variant="label" />
        {!!detail && (
          <Text tone="secondary" variant="caption">
            {detail}
          </Text>
        )}
      </View>
      <Icon name="chevronRight" size="xs" tone="muted" />
    </Pressable>
  );
}
