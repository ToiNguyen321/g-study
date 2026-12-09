import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { SearchBar } from '@/presentation/components/search-bar';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Secondary archive filters use compact pills so they cannot compete with the primary Library scopes. */
export function LibraryFilters({
  query,
  onQueryChange,
  archived,
  onArchivedChange,
  resultCount,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  archived: boolean;
  onArchivedChange: (archived: boolean) => void;
  resultCount: number | null;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.intro}>
        <Text
          t18n="library.collectionTitle"
          variant="sectionTitle"
          accessibilityRole="header"
        />

        {resultCount !== null && (
          <Text
            variant="caption"
            tone="secondary"
            testID="library.resultCount"
          >{`${resultCount} ${translate('library.readingUnit')}`}</Text>
        )}
      </View>
      <SearchBar
        value={query}
        onChangeText={onQueryChange}
        labelKey="library.search"
        testID="library.input.search"
        clearTestID="library.button.clearSearch"
      />
      <View style={styles.toolbar}>
        <View style={styles.options}>
          {([false, true] as const).map(value => {
            const selected = value === archived;
            const label = value ? 'library.archived' : 'library.active';
            return (
              <Pressable
                key={String(value)}
                accessibilityRole="button"
                accessibilityLabel={translate(label)}
                accessibilityState={{ selected }}
                onPress={() => onArchivedChange(value)}
                testID={
                  value ? 'library.filter.archived' : 'library.filter.active'
                }
                style={({ pressed }) => [
                  styles.option,
                  selected && styles.selected,
                  !selected && pressed && styles.pressed,
                ]}
              >
                <View style={styles.optionContent}>
                  {selected && (
                    <Icon name="check" size="xs" tone="onSelected" />
                  )}
                  <View style={styles.optionLabel}>
                    <Text
                      t18n={label}
                      variant="label"
                      align="center"
                      tone={selected ? 'onSelected' : 'secondary'}
                    />
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}
