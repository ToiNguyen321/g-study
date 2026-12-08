import { Pressable, View } from 'react-native';

import type { PronunciationDetails } from '@/domain/entities/pronunciation/pronunciation';
import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { bandLabels, displayBand } from './labels';
import { styles } from './styles';

/** Each chip is keyed and labeled by its saved word span. The full sentence is
 * shown above, so punctuation/gaps must not become stray flex-layout items here.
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
  const content = details.words.map((word, index) => {
    const band = displayBand(word.score);
    const label = translate(bandLabels[band]);
    return (
      <Pressable
        key={`${word.startUtf16}:${word.endUtf16}`}
        accessibilityRole="button"
        accessibilityState={{ selected: selected === index }}
        accessibilityLabel={`${word.text}, ${label}${
          word.score === null ? '' : `, ${Math.round(word.score)}/100`
        }`}
        onPress={() => onSelect(index)}
        style={[
          styles.chip,
          styles[band],
          selected === index && styles.selected,
        ]}
        testID={`pronunciation.word.${index}`}
      >
        <Text variant="label">
          {referenceText.slice(word.startUtf16, word.endUtf16)}
        </Text>
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
      </Pressable>
    );
  });
  return (
    <View style={styles.words} testID="pronunciation.words">
      {content}
    </View>
  );
}
