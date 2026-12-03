import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/**
 * Single-tap practice mode row replacing duplicated card + button blocks.
 */
export function PracticeModeCard({
  icon,
  titleKey,
  descriptionKey,
  disabled = false,
  onPress,
  testID,
}: {
  icon: IconName;
  titleKey: TranslationKey;
  descriptionKey: TranslationKey;
  disabled?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const title = translate(titleKey);
  const description = translate(descriptionKey);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      style={({ pressed }) => [
        styles.card,
        disabled && styles.disabled,
        !disabled && pressed && styles.pressed,
      ]}
      testID={testID}
    >
      <View style={[styles.iconBadge, disabled && styles.iconBadgeDisabled]}>
        <Icon name={icon} size="sm" tone={disabled ? 'muted' : 'onSelected'} />
      </View>
      <View style={styles.body}>
        <Text
          t18n={titleKey}
          variant="cardTitle"
          tone={disabled ? 'disabled' : 'primary'}
        />
        <Text
          t18n={descriptionKey}
          variant="bodySmall"
          tone={disabled ? 'disabled' : 'secondary'}
        />
      </View>
      <Icon
        name="chevronRight"
        size="xs"
        tone={disabled ? 'muted' : 'action'}
      />
    </Pressable>
  );
}
