import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useLocalWorkspace } from '@/app/local-workspace-provider';
import type { ReviewDecksSummary } from '@/domain/entities/review/review';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import { localApp } from '@/di/local-app';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Loading } from '@/presentation/components/loading';
import { Text } from '@/presentation/components/text';
import type { ReviewDeckScope } from '../hook';
import { styles } from '../styles';

const tabs = [
  ['all', 'review.source.all'],
  ['material', 'review.source.reading'],
  ['topic', 'review.deck.byTopic'],
  ['deck', 'review.source.personal'],
] as const;

type PickerRow = {
  id: string;
  title: string;
  count: number;
  scope: ReviewDeckScope;
};

/** Lists study sources only, with search scoped to the active source type. */
export function DeckPickerPopup({
  decks,
  currentScope,
  onSelect,
  onManage,
}: {
  decks: ReviewDecksSummary;
  currentScope: ReviewDeckScope;
  onSelect: (scope: ReviewDeckScope) => void;
  onManage: () => void;
}) {
  const [tab, setTab] = useState(currentScope.kind);
  const [query, setQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [personal, setPersonal] = useState<PickerRow[]>();
  const [error, setError] = useState(false);
  const { profile, languageProfile } = useLocalWorkspace();

  useEffect(() => {
    if (tab !== 'deck') return;
    let active = true;
    setError(false);
    localApp
      .decks({ ownerId: profile.id, languageProfileId: languageProfile.id })
      .list(false)
      .then(result => {
        if (!active) return;
        if (result.kind === 'left') setError(true);
        else
          setPersonal(
            result.value.map(deck => ({
              id: deck.id,
              title: deck.name,
              count: deck.total,
              scope: { kind: 'deck', deckId: deck.id },
            })),
          );
      });
    return () => {
      active = false;
    };
  }, [tab, profile.id, languageProfile.id, revision]);

  const rowsByTab: Record<ReviewDeckScope['kind'], PickerRow[]> = {
    all: [
      {
        id: 'all',
        title: translate('review.source.allCards'),
        count: decks.all.totalCount,
        scope: { kind: 'all' },
      },
    ],
    material: decks.materials
      .filter(item => item.totalCount > 0)
      .map(item => ({
        id: item.id,
        title: item.title,
        count: item.totalCount,
        scope: { kind: 'material', materialId: item.id },
      })),
    topic: decks.topics
      .filter(item => item.totalCount > 0)
      .map(item => ({
        id: item.id,
        title: item.title,
        count: item.totalCount,
        scope: { kind: 'topic', tag: item.id },
      })),
    deck: personal ?? [],
  };
  const term = englishLanguageProcessor.normalize(query);
  const rows = rowsByTab[tab].filter(item =>
    englishLanguageProcessor.normalize(item.title).includes(term),
  );

  function isSelected(item: PickerRow) {
    switch (currentScope.kind) {
      case 'all':
        return item.scope.kind === 'all';
      case 'material':
        return (
          item.scope.kind === 'material' && item.id === currentScope.materialId
        );
      case 'topic':
        return item.scope.kind === 'topic' && item.id === currentScope.tag;
      case 'deck':
        return item.scope.kind === 'deck' && item.id === currentScope.deckId;
    }
  }

  return (
    <View style={styles.deckPopupRoot}>
      <View style={styles.deckPickerControls}>
        <View style={styles.modeSegmented}>
          {tabs.map(([value, label]) => (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === value }}
              onPress={() => {
                setQuery('');
                setTab(value);
              }}
              style={[styles.modeTab, tab === value && styles.modeTabActive]}
              testID={`review.deck.tab.${value}`}
            >
              <Text
                t18n={label}
                variant="caption"
                align="center"
                tone={tab === value ? 'action' : 'secondary'}
              />
            </Pressable>
          ))}
        </View>
        {tab !== 'all' && (
          <Input
            labelKey="review.source.search"
            testID="review.source.search"
            value={query}
            onChangeText={setQuery}
          />
        )}
      </View>
      <FlatList
        data={rows}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.deckPopupContent}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustsScrollIndicatorInsets={false}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          tab === 'deck' && error ? (
            <Block gap="sm">
              <Text
                t18n="deck.loadError"
                tone="error"
                accessibilityRole="alert"
              />
              <Button
                variant="outline"
                t18n="common.retry"
                onPress={() => setRevision(value => value + 1)}
              />
            </Block>
          ) : tab === 'deck' && !personal ? (
            <Loading />
          ) : (
            <Text
              t18n={
                term
                  ? 'review.source.noMatches'
                  : tab === 'deck'
                  ? 'deck.empty'
                  : 'review.source.noCards'
              }
              tone="secondary"
            />
          )
        }
        ListFooterComponent={
          tab === 'deck' ? (
            <Button
              variant="outline"
              t18n="review.source.manage"
              onPress={onManage}
              testID="review.source.manage"
            />
          ) : undefined
        }
        renderItem={({ item }) => {
          const selected = isSelected(item);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onSelect(item.scope)}
              style={[
                styles.deckItemButton,
                selected && styles.deckItemButtonSelected,
              ]}
              testID={
                item.scope.kind === 'all'
                  ? 'review.deck.option.all'
                  : `review.deck.option.${tab}.${item.id}`
              }
            >
              <View style={styles.deckItemTitleWrap}>
                <Text
                  variant="label"
                  tone={selected ? 'onSelected' : 'primary'}
                >
                  {item.title}
                </Text>
                <Text
                  variant="caption"
                  tone={selected ? 'onSelected' : 'secondary'}
                >
                  {`${item.count} ${translate(
                    tab === 'deck' ? 'review.study.senses' : 'review.cardCount',
                  )}`}
                </Text>
              </View>
              {selected && <Icon name="check" tone="onSelected" size="sm" />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
