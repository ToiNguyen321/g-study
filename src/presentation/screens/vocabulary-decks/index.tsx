import { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Header } from '@/presentation/components/header';
import { Input } from '@/presentation/components/input';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Text } from '@/presentation/components/text';
import { translate } from '@/locales/i18n';

type Deck = {
  id: string;
  name: string;
  revision: number;
  total: number;
  words: number;
  due: number;
};

export function VocabularyDecksScreen() {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { profile, languageProfile } = useLocalWorkspace();
  const [archived, setArchived] = useState(false);
  const [decks, setDecks] = useState<Deck[]>([]);
  const [editing, setEditing] = useState<Deck | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const scope = { ownerId: profile.id, languageProfileId: languageProfile.id };
  useEffect(() => {
    if (!focused) return;
    let active = true;
    localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .list(archived)
      .then(result => {
        if (!active) return;
        if (result.kind === 'right') {
          setDecks(result.value);
          setError(false);
        } else setError(true);
      });
    return () => {
      active = false;
    };
  }, [focused, profile.id, languageProfile.id, archived, attempt]);
  async function rename() {
    if (!editing) return;
    const result = await localApp
      .decks(scope)
      .rename(editing.id, editing.revision, name);
    if (result.kind === 'left') setError(true);
    else {
      setEditing(null);
      setAttempt(value => value + 1);
    }
  }
  async function archive(deck: Deck) {
    const result = await localApp
      .decks(scope)
      .setArchived(deck.id, deck.revision, !archived);
    if (result.kind === 'left') setError(true);
    else setAttempt(value => value + 1);
  }
  return (
    <>
      <Header titleKey="deck.title" onBack={navigation.goBack} />
      <ScreenWrapper scroll safeAreaEdges={['left', 'right', 'bottom']}>
        <Block gap="md">
          <Button
            t18n={archived ? 'deck.showActive' : 'deck.showArchived'}
            variant="outline"
            onPress={() => setArchived(value => !value)}
          />
          {error && <Text t18n="deck.error" tone="error" />}
          {editing && (
            <Block gap="sm">
              <Input
                labelKey="import.deckName"
                value={name}
                onChangeText={setName}
                maxLength={120}
              />
              <Button
                t18n="deck.saveName"
                onPress={() => {
                  void rename();
                }}
              />
              <Button
                t18n="common.cancel"
                variant="outline"
                onPress={() => setEditing(null)}
              />
            </Block>
          )}
          {decks.length === 0 && <Text t18n="deck.empty" tone="secondary" />}
          {decks.map(deck => (
            <Card key={deck.id}>
              <Block gap="sm">
                <Text variant="cardTitle">{deck.name}</Text>
                <Text>{`${deck.total} ${translate('deck.cards')}`}</Text>
                <Text tone="secondary">{`${deck.words} ${translate(
                  'deck.words',
                )} · ${deck.due} ${translate('deck.due')}`}</Text>
                {!archived && (
                  <Button
                    t18n="deck.study"
                    onPress={() =>
                      navigation.navigate('Review', { deckId: deck.id })
                    }
                  />
                )}
                <Button
                  t18n="deck.view"
                  variant="outline"
                  onPress={() =>
                    navigation.navigate('VocabularyDeckDetail', {
                      deckId: deck.id,
                      title: deck.name,
                    })
                  }
                />
                <Button
                  t18n="deck.rename"
                  variant="outline"
                  onPress={() => {
                    setEditing(deck);
                    setName(deck.name);
                  }}
                />
                <Button
                  t18n={archived ? 'deck.restore' : 'deck.archive'}
                  variant="outline"
                  onPress={() => {
                    if (archived) {
                      void archive(deck);
                      return;
                    }
                    Alert.alert(
                      translate('deck.archiveConfirm'),
                      translate('deck.archiveDescription'),
                      [
                        { text: translate('common.cancel'), style: 'cancel' },
                        {
                          text: translate('deck.archive'),
                          onPress: () => {
                            void archive(deck);
                          },
                        },
                      ],
                    );
                  }}
                />
              </Block>
            </Card>
          ))}
        </Block>
      </ScreenWrapper>
    </>
  );
}
