import { Pressable, View } from 'react-native';
import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import type { IconName } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

export type ReaderToolAction = {
  id: string;
  label: TranslationKey;
  icon: IconName;
  disabled?: boolean;
  run: () => void;
};
/** Separates reading modes from contextual actions. Rows wrap labels at large font sizes;
 * navigation/dismissal remains with the Reader owner, and no repository is called here.
 */
export function ReaderArticleTools({
  modes,
  actions,
}: {
  modes: {
    id: string;
    label: TranslationKey;
    selected: boolean;
    run: () => void;
  }[];
  actions: ReaderToolAction[];
}) {
  return (
    <View style={styles.root} testID="reader.articleTools">
      <View style={styles.modeSection}>
        <Text t18n="reader.translationMode" variant="label" tone="secondary" />
        <View style={styles.modes} accessibilityRole="radiogroup">
          {modes.map(mode => (
            <Pressable
              key={mode.id}
              accessibilityRole="radio"
              accessibilityLabel={translate(mode.label)}
              accessibilityState={{ checked: mode.selected }}
              onPress={mode.run}
              testID={mode.id}
              style={({ pressed }) => [
                styles.mode(mode.selected),
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.label}>
                <Text
                  variant="label"
                  tone={mode.selected ? 'onSelected' : 'secondary'}
                >
                  {translate(mode.label)}
                </Text>
              </View>
              <View style={styles.check}>
                {mode.selected && <Icon name="check" size="sm" tone="action" />}
              </View>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.actions}>
        {actions.map((action, index) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            accessibilityLabel={translate(action.label)}
            accessibilityState={{ disabled: !!action.disabled }}
            disabled={action.disabled}
            onPress={action.run}
            testID={action.id}
            style={({ pressed }) => [
              styles.action,
              index > 0 && styles.divider,
              pressed && styles.pressed,
            ]}
          >
            <Icon
              name={action.icon}
              size="sm"
              tone={action.disabled ? 'muted' : 'action'}
            />
            <View style={styles.label}>
              <Text
                variant="body"
                tone={action.disabled ? 'disabled' : 'primary'}
              >
                {translate(action.label)}
              </Text>
            </View>
            <Icon name="chevronRight" size="sm" tone="muted" />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
