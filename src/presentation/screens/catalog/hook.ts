import { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { learningLevels } from '@/domain/learning/content';
import { useOfficialCatalog } from '@/presentation/features/learning/use-official-catalog';
import type { CatalogFolder } from '@/presentation/features/learning/catalog-folder-row/types';
/** Discovery hub owns only the content kind; level and topic navigation live in separate stack screens. */
export function useCatalog() {
  const data = useOfficialCatalog(),
    navigation = useNavigation();
  const [kind, setKind] = useState<'lesson' | 'deck'>('lesson');
  const entries = data.entries.filter(item => item.kind === kind);
  const folders: CatalogFolder[] = learningLevels.map(level => {
    const items = entries.filter(i => i.level === level);
    return {
      key: level,
      folderType: 'level',
      level,
      topic: null,
      count: items.length,
      downloaded: items.filter(i => i.status === 'downloaded').length,
    };
  });
  return {
    ...data,
    kind,
    setKind,
    folders,
    open(folder: CatalogFolder) {
      if (folder.level)
        navigation.navigate('CatalogItems', { level: folder.level, kind });
    },
    search: () => navigation.navigate('CatalogItems', { kind }),
  };
}
