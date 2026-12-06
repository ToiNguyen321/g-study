import { View } from 'react-native';

import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { SearchBar } from '@/presentation/components/search-bar';
import { styles } from './styles';

/** One fixed search row; the full filter form lives in a dismissible popup. */
export function VocabularyFilters({
  query,
  onQueryChange,
  filtered,
  onOpenFilters,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  filtered: boolean;
  onOpenFilters: () => void;
}) {
  return (
    <View style={styles.container}>
      <View style={styles.search}>
        <SearchBar
          value={query}
          onChangeText={onQueryChange}
          labelKey="vocabulary.search"
          testID="vocabulary.search"
          clearTestID="vocabulary.button.clearSearch"
        />
      </View>
      <Button
        iconOnly
        icon={
          <Icon name={filtered ? 'check' : 'filter'} size="sm" tone="action" />
        }
        t18n="vocabulary.filters"
        variant={filtered ? 'secondary' : 'ghost'}
        selected={filtered}
        onPress={onOpenFilters}
        testID="vocabulary.filters"
      />
    </View>
  );
}
