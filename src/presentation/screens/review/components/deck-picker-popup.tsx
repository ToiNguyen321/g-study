import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import type { ReviewDecksSummary } from '@/domain/entities/review/review';
import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import type { ReviewDeckScope } from '../hook';
import { styles } from '../styles';

export type DeckPickerTab = 'all' | 'material' | 'topic';

export function DeckPickerPopup({
  decks,
  currentScope,
  initialTab = 'all',
  onSelectAll,
  onSelectMaterial,
  onSelectTopic,
}: {
  decks: ReviewDecksSummary;
  currentScope: ReviewDeckScope;
  initialTab?: DeckPickerTab;
  onSelectAll: () => void;
  onSelectMaterial: (id: string) => void;
  onSelectTopic: (tag: string) => void;
}) {
  const [tab, setTab] = useState<DeckPickerTab>(initialTab);
  const dueSuffix = translate('review.stats.due');
  const cardSuffix = translate('review.cardCount');

  return (
    <View style={styles.deckPopupRoot}>
      <View style={styles.modeSegmented}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'all' }}
          onPress={() => setTab('all')}
          style={[styles.modeTab, tab === 'all' && styles.modeTabActive]}
          testID="review.deck.tab.all"
        >
          <Text
            t18n="review.deck.allTab"
            variant="caption"
            tone={tab === 'all' ? 'action' : 'secondary'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'material' }}
          onPress={() => setTab('material')}
          style={[styles.modeTab, tab === 'material' && styles.modeTabActive]}
          testID="review.deck.tab.material"
        >
          <Text
            t18n="review.deck.byMaterial"
            variant="caption"
            tone={tab === 'material' ? 'action' : 'secondary'}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: tab === 'topic' }}
          onPress={() => setTab('topic')}
          style={[styles.modeTab, tab === 'topic' && styles.modeTabActive]}
          testID="review.deck.tab.topic"
        >
          <Text
            t18n="review.deck.byTopic"
            variant="caption"
            tone={tab === 'topic' ? 'action' : 'secondary'}
          />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.deckPopupContent}
        automaticallyAdjustsScrollIndicatorInsets={false}
      >
        {tab === 'all' && (
          <Pressable
            accessibilityRole="button"
            onPress={onSelectAll}
            style={[
              styles.deckItemButton,
              currentScope.kind === 'all' && styles.deckItemButtonSelected,
            ]}
            testID="review.deck.option.all"
          >
            <View style={styles.deckItemTitleWrap}>
              <Text
                t18n="review.deck.all"
                variant="label"
                tone={currentScope.kind === 'all' ? 'onSelected' : 'primary'}
              />
              <Text variant="caption" tone="secondary">
                {`${decks.all.dueCount} ${dueSuffix} / ${decks.all.totalCount} ${cardSuffix}`}
              </Text>
            </View>
          </Pressable>
        )}

        {tab === 'material' &&
          (decks.materials.length === 0 ? (
            <Text
              t18n="review.deck.emptyMaterials"
              variant="bodySmall"
              tone="secondary"
            />
          ) : (
            decks.materials.map(material => {
              const selected =
                currentScope.kind === 'material' &&
                currentScope.materialId === material.id;
              return (
                <Pressable
                  key={material.id}
                  accessibilityRole="button"
                  onPress={() => onSelectMaterial(material.id)}
                  style={[
                    styles.deckItemButton,
                    selected && styles.deckItemButtonSelected,
                  ]}
                  testID={`review.deck.option.material.${material.id}`}
                >
                  <View style={styles.deckItemTitleWrap}>
                    <Text
                      variant="label"
                      tone={selected ? 'onSelected' : 'primary'}
                      numberOfLines={1}
                    >
                      {material.title}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {`${material.dueCount} ${dueSuffix} / ${material.totalCount} ${cardSuffix}`}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          ))}

        {tab === 'topic' &&
          (decks.topics.length === 0 ? (
            <Text
              t18n="review.deck.emptyTopics"
              variant="bodySmall"
              tone="secondary"
            />
          ) : (
            decks.topics.map(topic => {
              const selected =
                currentScope.kind === 'topic' && currentScope.tag === topic.id;
              return (
                <Pressable
                  key={topic.id}
                  accessibilityRole="button"
                  onPress={() => onSelectTopic(topic.id)}
                  style={[
                    styles.deckItemButton,
                    selected && styles.deckItemButtonSelected,
                  ]}
                  testID={`review.deck.option.topic.${topic.id}`}
                >
                  <View style={styles.deckItemTitleWrap}>
                    <Text
                      variant="label"
                      tone={selected ? 'onSelected' : 'primary'}
                      numberOfLines={1}
                    >
                      {topic.title}
                    </Text>
                    <Text variant="caption" tone="secondary">
                      {`${topic.dueCount} ${dueSuffix} / ${topic.totalCount} ${cardSuffix}`}
                    </Text>
                  </View>
                </Pressable>
              );
            })
          ))}
      </ScrollView>
    </View>
  );
}
