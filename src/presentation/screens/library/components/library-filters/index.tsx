import { View } from 'react-native';

import { SearchBar } from '@/presentation/components/search-bar';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/presentation/components/segmented-control';

import { styles } from './styles';

const archiveOptions: readonly SegmentedOption<boolean>[] = [
  { value: false, labelKey: 'library.active', testID: 'library.filter.active' },
  {
    value: true,
    labelKey: 'library.archived',
    testID: 'library.filter.archived',
  },
];

/**
 * Search input and Active/Archived segmented control for the Library screen.
 */
export function LibraryFilters({
  query,
  onQueryChange,
  archived,
  onArchivedChange,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  archived: boolean;
  onArchivedChange: (archived: boolean) => void;
}) {
  return (
    <View style={styles.container}>
      <SearchBar
        value={query}
        onChangeText={onQueryChange}
        labelKey="library.search"
        testID="library.input.search"
        clearTestID="library.button.clearSearch"
      />
      <SegmentedControl
        options={archiveOptions}
        value={archived}
        onChange={onArchivedChange}
      />
    </View>
  );
}
