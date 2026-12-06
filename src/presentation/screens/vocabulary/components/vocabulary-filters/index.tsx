import { View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { SearchBar } from '@/presentation/components/search-bar';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Search stays full width; the current scope is readable without opening the filter popup. */
export function VocabularyFilters({
  query,
  onQueryChange,
  filtered,
  onOpenFilters,
  summary,
  count,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  filtered: boolean;
  onOpenFilters: () => void;
  summary: string;
  count: number | null;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.heading}>
        <Text
          t18n="vocabulary.collectionTitle"
          variant="sectionTitle"
          accessibilityRole="header"
        />
        {count !== null && (
          <Text
            tone="secondary"
            variant="caption"
            testID="vocabulary.resultCount"
          >{`${count} ${translate('vocabulary.wordUnit')}`}</Text>
        )}
      </View>
      <SearchBar
        value={query}
        onChangeText={onQueryChange}
        labelKey="vocabulary.search"
        testID="vocabulary.search"
        clearTestID="vocabulary.button.clearSearch"
      />
      <View style={styles.toolbar}>
        <View style={styles.summary}>
          <Text
            tone="secondary"
            variant="bodySmall"
            testID="vocabulary.filterSummary"
          >
            {summary}
          </Text>
        </View>
        <Button
          icon={
            <Icon
              name={filtered ? 'check' : 'filter'}
              size="sm"
              tone={filtered ? 'onSelected' : 'action'}
            />
          }
          t18n="vocabulary.filters"
          variant={filtered ? 'secondary' : 'outline'}
          selected={filtered}
          onPress={onOpenFilters}
          testID="vocabulary.filters"
        />
      </View>
    </View>
  );
}
