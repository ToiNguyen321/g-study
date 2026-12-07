import { useEffect, useRef, useState } from 'react';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { StaticScreenProps } from '@react-navigation/native';
import { Alert, FlatList, Pressable, View } from 'react-native';

import { useLocalWorkspace } from '@/app/local-workspace-provider';
import { localApp } from '@/di/local-app';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { EmptyState } from '@/presentation/components/empty-state';
import { Header } from '@/presentation/components/header';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { styles as screenStyles } from '@/presentation/components/screen-wrapper/styles';
import { Text } from '@/presentation/components/text';
import { deckStyles } from '@/presentation/features/vocabulary-decks/styles';

import { AddSense } from './components/add-sense';

type Item = { id: string; vocabularyId: string; term: string; meaning: string };
type Deck = { id: string; name: string; revision: number; archived: boolean };
type Detail =
  | { status: 'error' | 'missing' }
  | { status: 'ready'; deck: Deck; items: Item[] };
type Props = StaticScreenProps<{ deckId: string; title: string }>;

/** Uses persisted archive state to gate editing and study at the detail entry point. */
export function VocabularyDeckDetailScreen({ route }: Props) {
  const navigation = useNavigation();
  const focused = useIsFocused();
  const { showPopup } = useOverlays();
  const { profile, languageProfile } = useLocalWorkspace();
  const ownerId = profile.id;
  const languageProfileId = languageProfile.id;
  const { deckId, title } = route.params;
  const [detail, setDetail] = useState<Detail>();
  const [query, setQuery] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState(false);
  const pending = useRef(false);
  const repo = localApp.decks({ ownerId, languageProfileId });

  useEffect(() => {
    if (!focused) return;
    let active = true;
    const currentRepo = localApp.decks({ ownerId, languageProfileId });
    Promise.all([currentRepo.get(deckId), currentRepo.items(deckId)]).then(
      ([deck, items]) => {
        if (!active) return;
        if (deck.kind === 'left' || items.kind === 'left')
          setDetail({ status: 'error' });
        else if (!deck.value) setDetail({ status: 'missing' });
        else
          setDetail({ status: 'ready', deck: deck.value, items: items.value });
      },
    );
    return () => {
      active = false;
    };
  }, [focused, ownerId, languageProfileId, deckId, attempt]);

  const data =
    detail?.status === 'ready' && detail.deck.id === deckId
      ? detail
      : undefined;
  const deck = data?.deck;
  const items = data?.items ?? [];
  const term = englishLanguageProcessor.normalize(query);
  const visible = items.filter(item =>
    englishLanguageProcessor
      .normalize(`${item.term} ${item.meaning}`)
      .includes(term),
  );

  function refresh() {
    setAttempt(value => value + 1);
  }

  async function mutate(action: () => ReturnType<typeof repo.removeItem>) {
    if (pending.current) return;
    pending.current = true;
    setSaving(true);
    setMutationError(false);
    const result = await action();
    pending.current = false;
    setSaving(false);
    if (result.kind === 'left') setMutationError(true);
    refresh();
  }

  function openAdd() {
    showPopup(<AddSense deckId={deckId} onAdded={refresh} />, {
      titleKey: 'deck.addExisting',
      height: '80%',
      scroll: false,
      contentPadding: false,
    });
  }

  function openActions() {
    showPopup(
      ({ dismiss }) => (
        <Block gap="sm">
          <Button
            t18n="deck.addExisting"
            variant="outline"
            onPress={() => {
              dismiss();
              openAdd();
            }}
          />
          <Button
            t18n="import.title"
            variant="outline"
            onPress={() => {
              dismiss();
              navigation.navigate('VocabularyImport', { deckId });
            }}
          />
        </Block>
      ),
      { titleKey: 'deck.actions' },
    );
  }

  function openCardActions(itemId: string) {
    showPopup(
      ({ dismiss }) => (
        <Button
          t18n="deck.remove"
          variant="destructive"
          onPress={() => {
            dismiss();
            confirmRemove(itemId);
          }}
        />
      ),
      { titleKey: 'deck.cardActions' },
    );
  }

  function confirmRemove(itemId: string) {
    Alert.alert(
      translate('deck.removeConfirm'),
      translate('deck.removeDescription'),
      [
        { text: translate('common.cancel'), style: 'cancel' },
        {
          text: translate('deck.remove'),
          style: 'destructive',
          onPress: () => {
            mutate(() => repo.removeItem(deckId, itemId));
          },
        },
      ],
    );
  }

  const footer = deck && (
    <View style={[screenStyles.column, deckStyles.footer]}>
      {deck.archived ? (
        <Button
          t18n="deck.restore"
          loading={saving}
          testID="deck.detail.restore"
          onPress={() => {
            mutate(() => repo.setArchived(deckId, deck.revision, false));
          }}
        />
      ) : (
        <Button
          t18n="deck.study"
          disabled={!items.length || saving}
          testID="deck.detail.study"
          onPress={() => navigation.navigate('Review', { deckId })}
        />
      )}
    </View>
  );

  return (
    <>
      <Header
        title={deck?.name ?? title}
        onBack={navigation.goBack}
        rightAction={
          deck && !deck.archived ? (
            <IconButton
              icon="more"
              labelKey="deck.actions"
              onPress={openActions}
              testID="deck.detail.actions"
            />
          ) : undefined
        }
      />
      <ScreenWrapper
        padding="none"
        contentWidth="full"
        safeAreaEdges={['left', 'right', 'bottom']}
        footer={footer}
        testID="deck.detail"
      >
        <FlatList
          style={screenStyles.fill}
          contentContainerStyle={[screenStyles.column, deckStyles.content]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustsScrollIndicatorInsets={false}
          keyboardShouldPersistTaps="handled"
          data={visible}
          keyExtractor={item => item.id}
          ListHeaderComponent={
            deck ? (
              <Block gap="sm">
                {deck.archived && (
                  <Text
                    t18n="deck.archivedHint"
                    tone="secondary"
                    testID="deck.detail.archived"
                  />
                )}
                {mutationError && (
                  <Text
                    t18n="deck.error"
                    tone="error"
                    accessibilityRole="alert"
                  />
                )}
                {items.length > 0 && (
                  <>
                    <Text variant="label">
                      {items.length + ' ' + translate('review.study.senses')}
                    </Text>
                    {!deck.archived && (
                      <Text
                        t18n="deck.sharedWordHint"
                        variant="bodySmall"
                        tone="secondary"
                      />
                    )}
                    <Input
                      labelKey="deck.search"
                      value={query}
                      onChangeText={setQuery}
                    />
                  </>
                )}
              </Block>
            ) : undefined
          }
          ListEmptyComponent={
            detail?.status === 'error' ? (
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
            ) : detail?.status === 'missing' ? (
              <EmptyState titleKey="deck.missing" />
            ) : !deck ? (
              <Loading />
            ) : term && items.length > 0 ? (
              <Text t18n="deck.noSenses" tone="secondary" />
            ) : (
              <EmptyState
                titleKey="deck.emptyCards"
                action={
                  deck.archived
                    ? undefined
                    : { labelKey: 'deck.addExisting', onPress: openAdd }
                }
              />
            )
          }
          renderItem={({ item }) => {
            const content = (
              <View style={deckStyles.rowText}>
                <Text variant="label">{item.term}</Text>
                <Text
                  variant="bodySmall"
                  tone="secondary"
                  numberOfLines={deck?.archived ? undefined : 2}
                >
                  {item.meaning}
                </Text>
              </View>
            );
            return (
              <View style={deckStyles.row}>
                {deck?.archived ? (
                  <View style={deckStyles.rowContent}>{content}</View>
                ) : (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityHint={translate('deck.editWord')}
                      style={({ pressed }) => [
                        deckStyles.rowContent,
                        pressed && deckStyles.pressed,
                      ]}
                      onPress={() =>
                        navigation.navigate('WordDetail', {
                          vocabularyId: item.vocabularyId,
                        })
                      }
                      testID={`deck.word.${item.id}`}
                    >
                      {content}
                      <Icon name="chevronRight" size="xs" tone="secondary" />
                    </Pressable>
                    <IconButton
                      icon="more"
                      labelKey="deck.cardActions"
                      disabled={saving}
                      onPress={() => openCardActions(item.id)}
                      testID={`deck.word.actions.${item.id}`}
                    />
                  </>
                )}
              </View>
            );
          }}
        />
      </ScreenWrapper>
    </>
  );
}
