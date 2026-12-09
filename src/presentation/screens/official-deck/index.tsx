import { FlatList } from 'react-native';
import type { StaticScreenProps } from '@react-navigation/native';
import { Header } from '@/presentation/components/header';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { Button } from '@/presentation/components/button';
import { useOfficialDeck } from './hook';

export function OfficialDeckScreen({
  route,
}: StaticScreenProps<{ deckId: string }>) {
  const m = useOfficialDeck(route.params.deckId);
  return (
    <>
      <Header titleKey="learning.decks" onBack={m.back} />
      <ScreenWrapper
        safeAreaEdges={['left', 'right', 'bottom']}
        testID="learning.deck.detail"
        footer={
          <Block gap="sm">
            {m.deck && (
              <Button
                t18n="downloads.addDeck"
                onPress={m.importDeck}
                testID="learning.deck.import"
              />
            )}
            {m.metadata && m.metadata.status !== 'downloaded' && (
              <Button
                t18n="updates.download"
                onPress={m.download}
                testID="learning.deck.download"
              />
            )}
          </Block>
        }
      >
        <FlatList
          data={m.deck?.entries ?? []}
          keyExtractor={(_, index) => String(index)}
          ListHeaderComponent={
            <Block gap="md">
              <Text variant="screenTitle">
                {m.deck?.title ?? m.metadata?.title ?? ''}
              </Text>
              {m.deck && (
                <Text variant="bodySmall" tone="secondary">{`${
                  m.deck.provenance.attribution
                }\n${m.deck.provenance.license ?? ''}`}</Text>
              )}
              {!m.deck && <Text t18n="updates.emptyContent" />}
            </Block>
          }
          renderItem={({ item }) => (
            <Block gap="xs">
              <Text variant="label">{item.term}</Text>
              <Text>{item.meaning}</Text>
            </Block>
          )}
        />
      </ScreenWrapper>
    </>
  );
}
