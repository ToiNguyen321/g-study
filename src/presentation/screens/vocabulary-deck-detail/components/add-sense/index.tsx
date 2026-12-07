import { useEffect, useRef, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

type Sense = { id: string; term: string; meaning: string; linked: boolean };

/** Picker owns its search and pending action; the parent owns the deck list. */
export function AddSense({
  deckId,
  onAdded,
}: {
  deckId: string;
  onAdded: () => void;
}) {
  const { profile, languageProfile } = useLocalWorkspace();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<Sense[]>([]);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const pendingAction = useRef(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      localApp
        .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
        .availableSenses(deckId, query)
        .then(result => {
          if (!active) return;
          if (result.kind === 'right') {
            setItems(result.value);
            setError(false);
          } else setError(true);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [deckId, profile.id, languageProfile.id, query, revision]);
  async function add(id: string) {
    if (pendingAction.current) return;
    pendingAction.current = true;
    setPending(id);
    const result = await localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .addSense(deckId, id);
    pendingAction.current = false;
    setPending(null);
    if (result.kind === 'left') setError(true);
    else {
      setRevision(value => value + 1);
      onAdded();
    }
  }
  return (
    <View style={styles.container}>
      <FlatList
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustsScrollIndicatorInsets={false}
        keyboardShouldPersistTaps="handled"
        data={items}
        keyExtractor={item => item.id}
        ListHeaderComponent={
          <Block gap="md">
            <Input
              labelKey="deck.search"
              value={query}
              onChangeText={setQuery}
            />
            {error && <Text t18n="deck.error" tone="error" />}
          </Block>
        }
        ListEmptyComponent={<Text t18n="deck.noSenses" tone="secondary" />}
        renderItem={({ item }) => (
          <Button
            text={`${item.term} · ${item.meaning}`}
            variant={item.linked ? 'secondary' : 'outline'}
            selected={item.linked}
            disabled={item.linked || pending !== null}
            loading={pending === item.id}
            onPress={() => {
              void add(item.id);
            }}
          />
        )}
      />
    </View>
  );
}
