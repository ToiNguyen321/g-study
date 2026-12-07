import { Pressable, View } from 'react-native';
import type { Question } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Text } from '@/presentation/components/text';
import { QuestionReview } from './review';
import { styles } from './styles';
/** Radio options expose the selected ID only. Keys/rationales are revealed after durable submission. */
export function LearningQuestion({
  question,
  selected,
  onSelect,
  disabled = false,
  submitted = false,
}: {
  question: Question;
  selected?: string;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
  submitted?: boolean;
}) {
  if (submitted) {
    return <QuestionReview question={question} selected={selected} />;
  }

  return (
    <Block gap="lg">
      <Text variant="sectionTitle" accessibilityRole="header">
        {question.prompt}
      </Text>
      <Block gap="md">
        {question.options.map((option, index) => (
          <Pressable
            key={option.id}
            accessibilityRole="radio"
            accessibilityLabel={option.text}
            accessibilityState={{
              checked: selected === option.id,
              disabled,
            }}
            disabled={disabled}
            onPress={() => onSelect(option.id)}
            style={[styles.option, selected === option.id && styles.selected]}
            testID={`learning.option.${option.id}`}
          >
            <View style={styles.marker}>
              <Text variant="label" tone="secondary">
                {String.fromCharCode(65 + index)}
              </Text>
            </View>
            <View style={styles.copy}>
              <Text tone={selected === option.id ? 'onSelected' : 'primary'}>
                {option.text}
              </Text>
            </View>
            <View
              style={[
                styles.radio,
                selected === option.id && styles.radioSelected,
              ]}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              {selected === option.id && <View style={styles.radioDot} />}
            </View>
          </Pressable>
        ))}
      </Block>
    </Block>
  );
}
