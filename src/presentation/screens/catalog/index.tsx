import { FlatList, View } from 'react-native';
import { CatalogFolderRow } from '@/presentation/features/learning/catalog-folder-row';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';
import { Block } from '@/presentation/components/block';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { CatalogKindPicker } from './components/kind-picker';
import { useCatalog } from './hook';
import { styles } from './styles';
/** Library discovery is a five-level directory. Opening it never renders a full content list. */
export function CatalogContent() {
  const m = useCatalog();
  return (
    <View style={styles.list}>
      <View style={[screenStyles.column, styles.controls]}>
        <CatalogKindPicker kind={m.kind} onChange={m.setKind} />
        <View style={styles.sectionHeading}>
          <Text t18n="catalog.chooseLevel" variant="sectionTitle" />
          <IconButton
            icon="search"
            labelKey="learning.search"
            onPress={m.search}
            testID="catalog.search.open"
          />
        </View>
      </View>
      <FlatList
        testID="learning.catalog"
        data={m.folders}
        keyExtractor={folder => folder.key}
        contentContainerStyle={screenStyles.column}
        renderItem={({ item }) => (
          <CatalogFolderRow
            folder={item}
            kind={m.kind}
            recommended={item.level === m.confirmedLevel}
            onOpen={() => m.open(item)}
          />
        )}
      />
      {m.failed && (
        <Block>
          <Text t18n="updates.emptyContent" tone="secondary" />
        </Block>
      )}
    </View>
  );
}
