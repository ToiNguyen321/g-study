import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Primary Library scope stays visible; search/archive state remains owned by the existing screen model. */
export function LibraryScopes({
  discover,
  onChange,
}: {
  discover: boolean;
  onChange: (discover: boolean) => void;
}) {
  return (
    <View style={styles.tabs}>
      {([false, true] as const).map(value => {
        const selected = value === discover;
        const label = value ? 'learning.explore' : 'learning.myLibrary';
        return (
          <Pressable
            key={String(value)}
            accessibilityRole="tab"
            accessibilityLabel={translate(label)}
            accessibilityState={{ selected }}
            onPress={() => onChange(value)}
            testID={value ? 'library.discover' : 'library.personal'}
            style={({ pressed }) => [
              styles.tab,
              selected && styles.selected,
              pressed && styles.pressed,
            ]}
          >
            <Icon
              name={value ? 'sparkles' : 'library'}
              size="sm"
              tone={selected ? 'action' : 'secondary'}
            />
            <Text
              t18n={label}
              variant="label"
              tone={selected ? 'action' : 'secondary'}
            />
          </Pressable>
        );
      })}
    </View>
  );
}
