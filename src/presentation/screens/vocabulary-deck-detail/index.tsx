import { useEffect, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import { Alert, FlatList } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { Input } from '@/presentation/components/input';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { translate } from '@/locales/i18n';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { AddSense } from './components/add-sense';

type Item = { id: string; vocabularyId: string; term: string; meaning: string };
type Props = StaticScreenProps<{ deckId: string; title: string }>;

export function VocabularyDeckDetailScreen({ route }: Props) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { showPopup } = useOverlays();
  const { profile, languageProfile } = useLocalWorkspace();
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [query, setQuery] = useState('');
  const { deckId, title } = route.params;
  useEffect(() => {
    if (!focused) return;
    let active = true;
    localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .items(deckId)
      .then(result => {
        if (!active) return;
        if (result.kind === 'right') {
          setItems(result.value);
          setError(false);
        } else setError(true);
      });
    return () => {
      active = false;
    };
  }, [focused, profile.id, languageProfile.id, deckId, revision]);
  async function remove(itemId: string) {
    const result = await localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .removeItem(deckId, itemId);
    if (result.kind === 'left') setError(true);
    else setRevision(value => value + 1);
  }
  return (
    <>
      <Header title={title} onBack={navigation.goBack} />
      <ScreenWrapper safeAreaEdges={['left', 'right', 'bottom']}>
        <FlatList
          data={items.filter(item =>
            englishLanguageProcessor
              .normalize(`${item.term} ${item.meaning}`)
              .includes(englishLanguageProcessor.normalize(query)),
          )}
          keyExtractor={item => item.id}
          ListHeaderComponent={
            <Block gap="md">
              <Text
                t18n="deck.personalEditHint"
                tone="secondary"
                variant="bodySmall"
              />
              <Button
                t18n="deck.study"
                onPress={() => navigation.navigate('Review', { deckId })}
              />
              <Button
                t18n="import.title"
                variant="outline"
                onPress={() =>
                  navigation.navigate('VocabularyImport', { deckId })
                }
              />
              <Button
                t18n="deck.addExisting"
                variant="outline"
                onPress={() =>
                  showPopup(
                    <AddSense
                      deckId={deckId}
                      onAdded={() => setRevision(value => value + 1)}
                    />,
                    {
                      titleKey: 'deck.addExisting',
                      height: '80%',
                      scroll: false,
                    },
                  )
                }
              />
              <Input
                labelKey="deck.search"
                value={query}
                onChangeText={setQuery}
              />
              {error && <Text t18n="deck.error" tone="error" />}
              {items.length === 0 && <Text t18n="deck.empty" />}
            </Block>
          }
          renderItem={({ item }) => (
            <Card>
              <Block gap="sm">
                <Text variant="cardTitle">{item.term}</Text>
                <Text>{item.meaning}</Text>
                <Button
                  t18n="deck.editWord"
                  variant="outline"
                  onPress={() =>
                    navigation.navigate('WordDetail', {
                      vocabularyId: item.vocabularyId,
                    })
                  }
                  testID={`deck.word.${item.id}`}
                />
                <Button
                  t18n="deck.remove"
                  variant="outline"
                  onPress={() =>
                    Alert.alert(
                      translate('deck.removeConfirm'),
                      translate('deck.removeDescription'),
                      [
                        { text: translate('common.cancel'), style: 'cancel' },
                        {
                          text: translate('deck.remove'),
                          onPress: () => {
                            void remove(item.id);
                          },
                        },
                      ],
                    )
                  }
                />
              </Block>
            </Card>
          )}
        />
      </ScreenWrapper>
    </>
  );
}
