import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Two existing destinations are exposed directly; dictionaries and mistakes remain in the header menu. */
export function VocabularyShortcuts({
  onDecks,
  onImport,
}: {
  onDecks: () => void;
  onImport: () => void;
}) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('deck.title')}
        onPress={onDecks}
        testID="vocabulary.quick.decks"
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Icon name="flashcard" tone="action" size="sm" />
        <View style={styles.copy}>
          <Text t18n="deck.title" variant="label" />
        </View>
        <Icon name="chevronRight" tone="muted" size="xs" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={translate('import.title')}
        onPress={onImport}
        testID="vocabulary.quick.import"
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Icon name="download" tone="action" size="sm" />
        <View style={styles.copy}>
          <Text t18n="import.title" variant="label" />
        </View>
        <Icon name="chevronRight" tone="muted" size="xs" />
      </Pressable>
    </View>
  );
}
