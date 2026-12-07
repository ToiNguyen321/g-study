import { Pressable, View } from 'react-native';

import type { PronunciationDetails } from '@/domain/entities/pronunciation/pronunciation';
import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { bandLabels, displayBand } from './labels';
import { styles } from './styles';

/** Offset identity preserves repeated words. Literal gaps retain punctuation and
 * unscored text; no indexOf search or generated sentence replaces the snapshot.
 */
export function PronunciationWordChips({
  details,
  referenceText,
  selected,
  onSelect,
}: {
  details: PronunciationDetails;
  referenceText: string;
  selected: number | null;
  onSelect: (index: number) => void;
}) {
  let end = 0;
  const content = details.words.map((word, index) => {
    const gap = referenceText.slice(end, word.startUtf16);
    end = word.endUtf16;
    const label = translate(bandLabels[displayBand(word.score)]);
    return (
      <View key={`${word.startUtf16}:${word.endUtf16}`} style={styles.words}>
        {!!gap && <Text>{gap}</Text>}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected === index }}
          accessibilityLabel={`${word.text}, ${label}${
            word.score === null ? '' : `, ${Math.round(word.score)}/100`
          }`}
          onPress={() => onSelect(index)}
          style={[styles.chip, selected === index && styles.selected]}
          testID={`pronunciation.word.${index}`}
        >
          <Text>{word.text}</Text>
          <Text variant="caption" tone="secondary">
            {label}
          </Text>
        </Pressable>
      </View>
    );
  });
  return (
    <View style={styles.words}>
      {content}
      <Text>{referenceText.slice(end)}</Text>
    </View>
  );
}
