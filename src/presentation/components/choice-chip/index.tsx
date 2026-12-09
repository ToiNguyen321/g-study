import { Pressable, View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { styles } from './styles';
/** Wrapping, 48dp choice with a stable border and explicit selection. Disabled choices preserve their label/selection and suppress changes. Caller owns single/multiple selection. */
export function ChoiceChip({
  label,
  selected,
  onPress,
  disabled = false,
  numberOfLines,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
  /** Optional label limit; omitted labels wrap. Short type selectors use one line to avoid Android fractional-width wrapping. */
  numberOfLines?: number;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={disabled ? undefined : onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.chip,
        selected && styles.selected,
        disabled && styles.disabled,
        !disabled && pressed && styles.pressed,
      ]}
    >
      {selected && (
        <Icon
          name="check"
          size="xs"
          tone={disabled ? 'secondary' : 'onSelected'}
        />
      )}
      <View style={styles.label}>
        <Text
          variant="label"
          numberOfLines={numberOfLines}
          tone={disabled ? 'disabled' : selected ? 'onSelected' : 'secondary'}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
