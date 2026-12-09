import { View } from 'react-native';
import { ChoiceChip } from '@/presentation/components/choice-chip';
import { translate } from '@/locales/i18n';
import { styles } from './styles';
/** Two mutually exclusive content kinds; wrap naturally on narrow screens and larger fonts. */
export function CatalogKindPicker({
  kind,
  onChange,
}: {
  kind: 'lesson' | 'deck';
  onChange: (kind: 'lesson' | 'deck') => void;
}) {
  return (
    <View style={styles.row}>
      {(['lesson', 'deck'] as const).map(value => (
        <ChoiceChip
          key={value}
          label={translate(
            value === 'lesson' ? 'learning.lessons' : 'learning.decks',
          )}
          selected={kind === value}
          onPress={() => onChange(value)}
          testID={`learning.kind.${value}`}
        />
      ))}
    </View>
  );
}
