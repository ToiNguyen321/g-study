import { View } from 'react-native';

import type { Question } from '@/domain/learning/content';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Read-only feedback for a submitted answer. An omitted answer remains distinct from a wrong choice. */
export function QuestionReview({
  question,
  selected,
}: {
  question: Question;
  selected?: string;
}) {
  const outcome = !selected
    ? 'unanswered'
    : selected === question.correctOptionId
    ? 'correct'
    : 'incorrect';

  return (
    <Block gap="md">
      <Text variant="sectionTitle" accessibilityRole="header">
        {question.prompt}
      </Text>
      <Text
        t18n={`learning.answerStatus.${outcome}`}
        variant="label"
        tone={
          outcome === 'correct'
            ? 'success'
            : outcome === 'incorrect'
            ? 'error'
            : 'warning'
        }
        testID={`learning.review.status.${question.id}`}
      />
      <Block gap="sm">
        {question.options.map((option, index) => {
          const correct = option.id === question.correctOptionId;
          const chosen = option.id === selected;
          const wrong = chosen && !correct;
          const marker = String.fromCharCode(65 + index);
          const status = [
            correct ? translate('learning.correctAnswer') : '',
            chosen ? translate('learning.answerStatus.yourChoice') : '',
          ]
            .filter(Boolean)
            .join(' · ');
          return (
            <View
              key={option.id}
              accessible
              accessibilityLabel={[
                marker,
                option.text,
                status,
                wrong ? translate('learning.answerStatus.incorrect') : '',
              ]
                .filter(Boolean)
                .join('. ')}
              style={[
                styles.option,
                correct && styles.correct,
                wrong && styles.incorrect,
              ]}
              testID={`learning.review.option.${option.id}`}
            >
              <View style={styles.marker}>
                <Text variant="label" tone="secondary">
                  {marker}
                </Text>
              </View>
              <View style={styles.copy}>
                <Text>{option.text}</Text>
                {!!status && (
                  <Text
                    variant="bodySmall"
                    tone={correct ? 'success' : 'error'}
                  >
                    {status}
                  </Text>
                )}
              </View>
              {(correct || wrong) && (
                <Icon
                  name={correct ? 'check' : 'close'}
                  tone={correct ? 'success' : 'error'}
                  size="sm"
                />
              )}
            </View>
          );
        })}
      </Block>
      <View style={styles.feedback}>
        <Text t18n="learning.answerStatus.explanation" variant="label" />
        <Text tone="secondary" variant="bodySmall">
          {question.rationaleVi}
        </Text>
      </View>
    </Block>
  );
}
