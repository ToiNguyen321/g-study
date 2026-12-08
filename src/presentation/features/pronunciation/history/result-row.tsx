import { Pressable, View } from 'react-native';

import type { PronunciationAssessment } from '@/domain/services/pronunciation';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Compact navigation to immutable assessments; selecting never runs inference. */
export function PronunciationHistoryRow({
  assessment,
  selected,
  onPress,
  disabled,
  index,
}: {
  assessment: PronunciationAssessment;
  selected: boolean;
  onPress: () => void;
  disabled: boolean;
  index: number;
}) {
  const score = Math.round(
    assessment.pronunciationDetails.rawScores.overall * 100,
  );
  const date = new Date(assessment.createdAt).toLocaleString('vi-VN');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${translate(
        'pronunciation.previousResult',
      )}, ${date}, ${score}/100`}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      testID={`pronunciation.history.item.${index}`}
      style={({ pressed }) => [
        styles.row,
        (selected || pressed) && styles.selected,
        disabled && styles.disabled,
      ]}
    >
      <View style={styles.score}>
        <Text variant="cardTitle">{score}</Text>
        <Text variant="caption" tone="secondary">
          /100
        </Text>
      </View>
      <View style={styles.description}>
        <Text variant="label" t18n="pronunciation.previousResult" />
        <Text variant="caption" tone="secondary">
          {date}
        </Text>
      </View>
      <Icon name="chevronRight" tone="secondary" size="sm" />
    </Pressable>
  );
}
