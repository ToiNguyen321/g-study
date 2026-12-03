import { View } from 'react-native';

import type { VocabularyStatus } from '@/domain/entities/vocabulary/vocabulary';
import { Button } from '@/presentation/components/button';
import { SearchBar } from '@/presentation/components/search-bar';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/presentation/components/segmented-control';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';

import { styles } from './styles';

const archiveOptions: readonly SegmentedOption<boolean>[] = [
  {
    value: false,
    labelKey: 'vocabulary.active',
    testID: 'vocabulary.activeFilter',
  },
  {
    value: true,
    labelKey: 'vocabulary.archived',
    testID: 'vocabulary.archiveFilter',
  },
];

/**
 * Search, archive segment, and balanced material/status filters for Vocabulary.
 */
export function VocabularyFilters({
  query,
  onQueryChange,
  archived,
  onArchivedChange,
  selectedMaterialTitle,
  status,
  onOpenMaterials,
  onOpenStatuses,
}: {
  query: string;
  onQueryChange: (value: string) => void;
  archived: boolean;
  onArchivedChange: (archived: boolean) => void;
  selectedMaterialTitle?: string;
  status?: VocabularyStatus;
  onOpenMaterials: () => void;
  onOpenStatuses: () => void;
}) {
  return (
    <View style={styles.container}>
      <SearchBar
        value={query}
        onChangeText={onQueryChange}
        labelKey="vocabulary.search"
        testID="vocabulary.search"
        clearTestID="vocabulary.button.clearSearch"
      />
      <SegmentedControl
        options={archiveOptions}
        value={archived}
        onChange={onArchivedChange}
      />
      <View style={styles.filterRow}>
        <View style={styles.filterCell}>
          {selectedMaterialTitle !== undefined ? (
            <Button
              text={selectedMaterialTitle}
              variant="outline"
              onPress={onOpenMaterials}
              testID="vocabulary.materialFilter"
            />
          ) : (
            <Button
              t18n="vocabulary.allMaterials"
              variant="outline"
              onPress={onOpenMaterials}
              testID="vocabulary.materialFilter"
            />
          )}
        </View>
        <View style={styles.filterCell}>
          <Button
            t18n={
              status ? vocabularyStatusLabels[status] : 'vocabulary.allStatuses'
            }
            variant="outline"
            onPress={onOpenStatuses}
            testID="vocabulary.statusFilter"
          />
        </View>
      </View>
    </View>
  );
}
