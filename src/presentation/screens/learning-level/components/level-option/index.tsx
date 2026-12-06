import { Pressable, View } from 'react-native';
import type { LearningLevel } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';
const keys = {
  A1: { title: 'learning.levelName.A1', description: 'learning.level.A1' },
  A2: { title: 'learning.levelName.A2', description: 'learning.level.A2' },
  B1: { title: 'learning.levelName.B1', description: 'learning.level.B1' },
  B2: { title: 'learning.levelName.B2', description: 'learning.level.B2' },
  C1: { title: 'learning.levelName.C1', description: 'learning.level.C1' },
} as const;
/** Single level radio row. Selection remains screen-owned and never locks other learning content. */
export function LevelOption({
  level,
  selected,
  disabled,
  onSelect,
}: {
  level: LearningLevel;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${level}, ${translate(
        keys[level].title,
      )}, ${translate(keys[level].description)}`}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onSelect}
      style={({ pressed }) => [
        styles.row,
        selected && styles.selected,
        pressed && styles.pressed,
      ]}
      testID={`learning.level.${level}`}
    >
      <View style={[styles.badge, selected && styles.selectedBadge]}>
        <Text variant="sectionTitle" tone="action">
          {level}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text
          t18n={keys[level].title}
          variant="cardTitle"
          tone={selected ? 'onSelected' : 'primary'}
        />
        <Text
          t18n={keys[level].description}
          variant="bodySmall"
          tone={selected ? 'onSelected' : 'secondary'}
        />
      </View>
      <View style={[styles.circle, selected && styles.selectedCircle]}>
        {selected && <Icon name="check" size="xs" tone="onPrimary" />}
      </View>
    </Pressable>
  );
}
