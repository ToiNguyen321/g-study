import { useUnistyles } from 'react-native-unistyles';
import type { ComponentRef, ReactNode, Ref } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

const labelTones = {
  primary: 'onPrimary',
  secondary: 'onSelected',
  outline: 'action',
  ghost: 'action',
  destructive: 'error',
} as const;

type ButtonProps = {
  onPress: () => void;
  variant?: keyof typeof labelTones;
  disabled?: boolean;
  selected?: boolean;
  loading?: boolean;
  /** Left alignment wraps list choices and keeps their content inset stable across variants. */
  align?: 'left' | 'center';
  testID?: string;
  pressableRef?: Ref<ComponentRef<typeof Pressable>>;
} & (
  | { t18n: TranslationKey; text?: never; icon?: ReactNode; iconOnly?: false }
  | { text: string; t18n?: never; icon?: ReactNode; iconOnly?: false }
  | { t18n: TranslationKey; text?: never; icon: ReactNode; iconOnly: true }
);

/** Pressable with a translated or dynamic label. Disabled and busy buttons suppress actions. */
export function Button({
  onPress,
  variant = 'primary',
  disabled = false,
  selected,
  loading = false,
  align = 'center',
  icon,
  iconOnly = false,
  testID,
  pressableRef,
  t18n,
  text,
}: ButtonProps) {
  const { theme } = useUnistyles();
  const inactive = disabled || loading;
  const label = t18n === undefined ? text : translate(t18n);
  const labelContent = (
    <Text
      variant="label"
      tone={inactive ? 'disabled' : labelTones[variant]}
      align={align === 'left' ? 'left' : undefined}
    >
      {label}
    </Text>
  );

  return (
    <Pressable
      ref={pressableRef}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading, selected }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        align === 'left' && styles.leftAligned,
        align === 'left' &&
          variant !== 'outline' &&
          variant !== 'destructive' &&
          styles.leftBorderless,
        styles[variant],
        iconOnly && styles.iconOnly,
        inactive && styles.inactive,
        !inactive &&
          pressed &&
          styles[variant === 'primary' ? 'primaryPressed' : 'pressed'],
      ]}
    >
      {loading ? (
        <ActivityIndicator
          accessible={false}
          color={theme.colors.text.disabled}
        />
      ) : (
        icon
      )}
      {!iconOnly &&
        (align === 'left' ? (
          <View style={styles.leftLabel}>{labelContent}</View>
        ) : (
          labelContent
        ))}
    </Pressable>
  );
}
