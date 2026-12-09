import { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { DeckDefinition } from '@/domain/learning/content';
import { localApp } from '@/di/local-app';
import { useOfficialCatalog } from '@/presentation/features/learning/use-official-catalog';

export function useOfficialDeck(id: string) {
  const catalog = useOfficialCatalog(),
    navigation = useNavigation();
  const [deck, setDeck] = useState<DeckDefinition | null>(null);
  useEffect(() => {
    let active = true;
    localApp
      .learningDeck(id)
      .then(value => {
        if (active) setDeck(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [id, catalog.entries]);
  const metadata = catalog.entries.find(i => i.kind === 'deck' && i.id === id);
  return {
    deck,
    metadata,
    back: navigation.goBack,
    download: () =>
      navigation.navigate('LearningDownloads', { itemKey: `deck:${id}` }),
    importDeck: () =>
      navigation.navigate('VocabularyImport', { catalogDeckId: id }),
  };
}
