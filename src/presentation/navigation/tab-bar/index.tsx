import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Pressable, View } from 'react-native';

import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';

import { styles } from './styles';
import { translate, useUiLocale } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';

const tabIcons: Record<string, IconName> = {
  Home: 'home',
  Library: 'library',
  Vocabulary: 'vocabulary',
  Practice: 'practice',
  Progress: 'progress',
};
const tabTitles: Record<string, TranslationKey> = {
  Home: 'home.title',
  Library: 'library.title',
  Vocabulary: 'vocabulary.title',
  Practice: 'practice.title',
  Progress: 'progress.title',
};

/** Renders tab actions with FontAwesome SVG icons while delegating route state to React Navigation. */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const locale = useUiLocale();
  return (
    <ThemedSafeAreaView edges={['bottom', 'left', 'right']} style={styles.bar}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const label = tabTitles[route.name]
          ? translate(tabTitles[route.name], locale)
          : options.title ?? route.name;
        const selected = state.index === index;
        const iconName = tabIcons[route.name] ?? 'home';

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
              pressed && !selected && styles.pressed,
            ]}
          >
            <View style={[styles.pill, selected && styles.selected]}>
              <Icon
                name={iconName}
                size="sm"
                tone={selected ? 'onSelected' : 'secondary'}
              />
            </View>
            <Text
              variant="caption"
              tone={selected ? 'action' : 'secondary'}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ThemedSafeAreaView>
  );
}
