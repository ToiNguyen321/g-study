import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable } from 'react-native';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Renders tab actions while delegating route state and events to React Navigation. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  return (
    <ThemedSafeAreaView edges={['bottom', 'left', 'right']} style={styles.bar}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = options.title ?? route.name;
        const selected = state.index === index;

        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected }}
            testID={options.tabBarButtonTestID}
            onPress={() => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!selected && !event.defaultPrevented) {
                navigation.navigate(route.name, route.params);
              }
            }}
            onLongPress={() =>
              navigation.emit({ type: 'tabLongPress', target: route.key })
            }
            style={({ pressed }) => [
              styles.tab,
              selected && styles.selected,
              pressed && !selected && styles.pressed,
            ]}
          >
            <Text
              variant="caption"
              tone={selected ? 'onSelected' : 'secondary'}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ThemedSafeAreaView>
  );
}
