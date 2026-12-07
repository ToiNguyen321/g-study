import type { WordDraft } from '@/domain/entities/vocabulary/vocabulary';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';

import { vocabularyTypeLabels } from './labels';

/** Read-only lead for a prefilled vocabulary suggestion. Its draft remains editable below. */
export function SuggestedWordSummary({
  word,
}: {
  word: Pick<WordDraft, 'surfaceForm' | 'type' | 'phonetic' | 'partOfSpeech'>;
}) {
  const pronunciation = [word.phonetic, word.partOfSpeech]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card testID="vocabulary.editor.suggestedSummary">
      <Block gap="xs">
        <Text
          t18n={vocabularyTypeLabels[word.type]}
          variant="label"
          tone="action"
        />
        <Text variant="screenTitle" accessibilityRole="header">
          {word.surfaceForm}
        </Text>
        {!!pronunciation && (
          <Text variant="bodySmall" tone="secondary">
            {pronunciation}
          </Text>
        )}
      </Block>
    </Card>
  );
}
