import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, View } from 'react-native';
import { useIsFocused, useNavigation } from '@react-navigation/native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { SegmentedControl } from '@/presentation/components/segmented-control';
import { Text } from '@/presentation/components/text';
import { deckStyles } from '@/presentation/features/vocabulary-decks/styles';

import { RenameDeck } from './rename-deck';

type Deck = {
  id: string;
  name: string;
  revision: number;
  total: number;
  due: number;
};
type DeckList = { archived: boolean; decks: Deck[] | null };

const views = [
  { value: false, labelKey: 'deck.activeTab', testID: 'deck.tab.active' },
  { value: true, labelKey: 'deck.archivedTab', testID: 'deck.tab.archived' },
] as const;

/** Lists active or archived decks, with management actions attached to each row. */
export function VocabularyDecksScreen() {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { showPopup } = useOverlays();
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const languageProfileId = languageProfile.id;
  const [archived, setArchived] = useState(false);
  const [list, setList] = useState<DeckList>();
  const [mutationError, setMutationError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef(false);
  const repo = localApp.decks({ ownerId, languageProfileId });
  const decks = list?.archived === archived ? list.decks : undefined;

  useEffect(() => {
    if (!focused) return;
    let active = true;
    localApp
      .decks({ ownerId, languageProfileId })
      .list(archived)
      .then(result => {
        if (active)
          setList({
            archived,
            decks: result.kind === 'right' ? result.value : null,
          });
      });
    return () => {
      active = false;
    };
  }, [focused, ownerId, languageProfileId, archived, attempt]);

  function refresh() {
    setAttempt(value => value + 1);
  }

  async function setDeckArchived(deck: Deck) {
    if (pending.current) return;
    pending.current = true;
    setMutationError(false);
    const result = await repo.setArchived(deck.id, deck.revision, !archived);
    pending.current = false;
    if (result.kind === 'left') setMutationError(true);
    refresh();
  }

  function openRename(deck: Deck) {
    showPopup(
      ({ dismiss }) => (
        <RenameDeck
          name={deck.name}
          onSave={async name => {
            const result = await repo.rename(deck.id, deck.revision, name);
            if (result.kind === 'left') return false;
            refresh();
            dismiss();
            return true;
          }}
        />
      ),
      { titleKey: 'deck.rename' },
    );
  }

  function openActions(deck: Deck) {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            variant="outline"
            t18n="deck.rename"
            onPress={() => {
              dismiss();
              openRename(deck);
            }}
          />
          <Button
            variant="outline"
            t18n={archived ? 'deck.restore' : 'deck.archive'}
            onPress={() => {
              dismiss();
              if (archived) {
                setDeckArchived(deck);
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
                      setDeckArchived(deck);
                    },
                  },
                ],
              );
            }}
          />
        </Block>
      ),
      { titleKey: 'deck.actions' },
    );
  }

  return (
    <>
      <Header titleKey="deck.title" onBack={navigation.goBack} />
      <ScreenWrapper
        padding="none"
        contentWidth="full"
        safeAreaEdges={['left', 'right', 'bottom']}
      >
        <FlatList
          style={screenStyles.fill}
          contentContainerStyle={[screenStyles.column, deckStyles.content]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustsScrollIndicatorInsets={false}
          data={decks ?? []}
          keyExtractor={deck => deck.id}
          ListHeaderComponent={
            <Block gap="sm">
              <SegmentedControl
                options={views}
                value={archived}
                onChange={value => {
                  setArchived(value);
                  setMutationError(false);
                }}
              />
              {mutationError && (
                <Text
                  t18n="deck.error"
                  tone="error"
                  accessibilityRole="alert"
                />
              )}
            </Block>
          }
          ListEmptyComponent={
            decks === undefined ? (
              <Loading />
            ) : decks === null ? (
              <Block gap="sm">
                <Text
                  t18n="deck.loadError"
                  tone="error"
                  accessibilityRole="alert"
                />
                <Button
                  t18n="common.retry"
                  variant="outline"
                  onPress={refresh}
                />
              </Block>
            ) : archived ? (
              <EmptyState titleKey="deck.emptyArchived" />
            ) : (
              <EmptyState
                titleKey="deck.empty"
                descriptionKey="deck.createHint"
                action={{
                  labelKey: 'deck.createFromImport',
                  onPress: () => navigation.navigate('VocabularyImport'),
                }}
              />
            )
          }
          renderItem={({ item: deck }) => (
            <View style={deckStyles.row}>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [
                  deckStyles.rowContent,
                  pressed && deckStyles.pressed,
                ]}
                testID={`deck.row.${deck.id}`}
                onPress={() =>
                  navigation.navigate('VocabularyDeckDetail', {
                    deckId: deck.id,
                    title: deck.name,
                  })
                }
              >
                <View style={deckStyles.icon}>
                  <Icon
                    name={archived ? 'archive' : 'bookOpen'}
                    tone="onSelected"
                    size="sm"
                  />
                </View>
                <View style={deckStyles.rowText}>
                  <Text variant="label">{deck.name}</Text>
                  <Text variant="caption" tone="secondary">
                    {String(deck.total) +
                      ' ' +
                      translate('review.study.senses') +
                      (!archived && deck.due > 0
                        ? ' · ' + deck.due + ' ' + translate('deck.due')
                        : '')}
                  </Text>
                </View>
                <Icon name="chevronRight" size="xs" tone="secondary" />
              </Pressable>
              <IconButton
                icon="more"
                labelKey="deck.actions"
                onPress={() => openActions(deck)}
                testID={`deck.actions.${deck.id}`}
              />
            </View>
          )}
        />
      </ScreenWrapper>
    </>
  );
}
