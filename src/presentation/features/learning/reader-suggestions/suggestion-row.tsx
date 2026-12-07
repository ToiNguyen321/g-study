import { Pressable, View } from 'react-native';

import type { LessonWord } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

export function SuggestionRow({
  word,
  index,
  context,
  checked,
  expanded,
  busy,
  error,
  onToggle,
  onEdit,
}: {
  word: LessonWord;
  index: number;
  context?: string;
  checked?: boolean;
  expanded: boolean;
  busy: boolean;
  error: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const pronunciation = [word.phonetic, word.partOfSpeech]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card>
      <Block gap={expanded ? 'md' : 'none'}>
        <Pressable
          accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
          accessibilityLabel={`${word.term}. ${word.meaning}`}
          accessibilityState={
            checked === undefined
              ? { expanded, disabled: busy }
              : { checked, disabled: busy }
          }
          disabled={busy}
          onPress={onToggle}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          testID={`learning.word.expand.${index}`}
        >
          <View style={styles.copy}>
            <Text variant="cardTitle">{word.term}</Text>
            <Text variant="bodySmall" tone="secondary">
              {word.meaning}
            </Text>
          </View>
          {checked === undefined ? (
            <View style={expanded && styles.expandedChevron}>
              <Icon name="chevronRight" tone="action" size="xs" />
            </View>
          ) : (
            <View style={[styles.check, checked && styles.checked]}>
              {checked && <Icon name="check" size="xs" tone="onSelected" />}
            </View>
          )}
        </Pressable>
        {expanded && (
          <Block gap="sm" testID={`learning.word.details.${index}`}>
            {!!pronunciation && (
              <Text variant="bodySmall" tone="secondary">
                {pronunciation}
              </Text>
            )}
            {context && (
              <Block gap="xs">
                <Text t18n="reader.annotation.context" variant="label" />
                <Text>{context}</Text>
              </Block>
            )}
            {word.example && word.example !== context && (
              <Text>{word.example}</Text>
            )}
            {word.exampleTranslation && (
              <Text variant="bodySmall" tone="secondary">
                {word.exampleTranslation}
              </Text>
            )}
            {error && (
              <Text
                t18n="learning.error"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <Button
              t18n="learning.saveToVocabulary"
              variant="outline"
              loading={busy}
              onPress={onEdit}
              testID={`learning.word.save.${index}`}
            />
          </Block>
        )}
      </Block>
    </Card>
  );
}
