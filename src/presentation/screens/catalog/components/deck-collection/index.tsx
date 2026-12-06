import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { DeckDefinition } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Keeps the ten bundled decks reachable without pushing the reading list below ten large cards. */
export function CatalogDeckCollection({
  decks,
  copies,
  disabled,
  onOpen,
}: {
  decks: DeckDefinition[];
  copies: readonly { catalogDeckId: string; unavailable: boolean }[];
  disabled: boolean;
  onOpen: (catalogDeckId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.collection}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${translate('learning.decks')}, ${
          decks.length
        } ${translate('learning.deckUnit')}`}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(value => !value)}
        testID="learning.catalog.decks.toggle"
        style={({ pressed }) => [styles.heading, pressed && styles.pressed]}
      >
        <View style={styles.icon}>
          <Icon name="flashcard" tone="onSelected" />
        </View>
        <View style={styles.copy}>
          <Text t18n="learning.decks" variant="cardTitle" />
          <Text tone="secondary" variant="caption">{`${
            decks.length
          } ${translate('learning.deckUnit')} · ${translate(
            'learning.bundledShort',
          )}`}</Text>
        </View>
        <Icon
          name={expanded ? 'close' : 'chevronRight'}
          size="sm"
          tone="action"
        />
      </Pressable>
      {expanded && (
        <View style={styles.body}>
          <Block gap="md">
            <Text
              t18n="learning.deckOriginalHint"
              tone="secondary"
              variant="bodySmall"
            />
            {decks.map(deck => {
              const copy = copies.find(item => item.catalogDeckId === deck.id);
              return (
                <Card key={deck.id}>
                  <Block gap="md">
                    <Block gap="xs">
                      <Text variant="cardTitle">{deck.title}</Text>
                      <Text tone="secondary" variant="caption">{`${
                        deck.level
                      } · ${deck.entries.length} ${translate(
                        'learning.entryUnit',
                      )}`}</Text>
                    </Block>
                    {copy?.unavailable && (
                      <Text
                        t18n="learning.personalDeckUnavailable"
                        tone="secondary"
                        variant="bodySmall"
                      />
                    )}
                    <Button
                      t18n={
                        copy?.unavailable
                          ? 'learning.managePersonalDeck'
                          : copy
                          ? 'learning.openPersonalDeck'
                          : 'learning.addPersonalDeck'
                      }
                      onPress={() => onOpen(deck.id)}
                      disabled={disabled}
                      variant="outline"
                      testID={`learning.deck.${deck.id}`}
                    />
                  </Block>
                </Card>
              );
            })}
          </Block>
        </View>
      )}
    </View>
  );
}
