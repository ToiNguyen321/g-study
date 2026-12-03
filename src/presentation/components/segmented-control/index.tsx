import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

export type SegmentedOption<T extends string | boolean> = {
  value: T;
  labelKey: TranslationKey;
  testID?: string;
};

/**
 * Multi-option segmented selector using semantic selection tokens and 48 dp targets.
 */
export function SegmentedControl<T extends string | boolean>({
  options,
  value,
  onChange,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.container}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            accessibilityRole="button"
            accessibilityLabel={translate(option.labelKey)}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                onChange(option.value);
              }
            }}
            style={({ pressed }) => [
              styles.segment,
              selected && styles.selected,
              !selected && pressed && styles.pressed,
            ]}
            testID={option.testID}
          >
            {selected && <Icon name="check" size="xs" tone="onSelected" />}
            <Text
              variant="label"
              tone={selected ? 'onSelected' : 'secondary'}
              numberOfLines={1}
            >
              {translate(option.labelKey)}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
