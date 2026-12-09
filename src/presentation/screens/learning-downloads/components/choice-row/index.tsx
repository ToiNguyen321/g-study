import { Pressable, View } from 'react-native';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { styles } from './styles';
/** A readable full-width choice. Selection remains owned by the manager, including when a level has no missing items. */
export function DownloadChoiceRow({
  label,
  detail,
  selected,
  onPress,
  testID,
}: {
  label: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={detail ? `${label}. ${detail}` : label}
      accessibilityState={{ checked: selected, selected }}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.box, selected && styles.checked]}>
        {selected && <Icon name="check" tone="onSelected" size="xs" />}
      </View>
      <View style={styles.content}>
        <Text variant="label">{label}</Text>
        {detail && (
          <Text variant="caption" tone="secondary">
            {detail}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
