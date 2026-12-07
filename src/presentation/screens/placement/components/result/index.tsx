import { useState } from 'react';
import { View } from 'react-native';
import { learningLevels } from '@/domain/learning/content';
import type { PlacementAttempt } from '@/domain/learning/content';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { LearningQuestion } from '@/presentation/features/learning/question';
import { styles } from '../../styles';
/** Submitted screening result; reviewing answers never mutates the original attempt. */
export function PlacementResult({
  attempt,
  busy,
  available,
  onAccept,
  onSelfSelect,
  onRetake,
}: {
  attempt: PlacementAttempt;
  busy: boolean;
  available: boolean;
  onAccept: () => void;
  onSelfSelect: () => void;
  onRetake: () => void;
}) {
  const [show, setShow] = useState(false);
  const result = attempt.result;
  if (!result) return null;
  return (
    <Block gap="xl">
      <View style={styles.result}>
        <Text
          t18n="learning.suggestedLevel"
          variant="label"
          tone="onSelected"
        />
        <Text variant="display" tone="onSelected" testID="placement.result">
          {result.recommendation}
        </Text>
        <Text
          t18n="learning.resultHint"
          variant="bodySmall"
          tone="onSelected"
        />
      </View>
      <Block>
        {learningLevels.map(level => (
          <View key={level} style={styles.band}>
            <Text variant="label">{level}</Text>
            <Text tone="secondary">{`${result.scores[level]}/5`}</Text>
          </View>
        ))}
      </Block>
      {result.lowConfidence && (
        <Text t18n="learning.lowConfidence" tone="warning" />
      )}
      <Text t18n="learning.testDisclaimer" variant="caption" tone="secondary" />
      <Button
        t18n="learning.acceptResult"
        onPress={onAccept}
        loading={busy}
        testID="placement.accept"
      />
      <Button
        t18n="learning.selfSelect"
        onPress={onSelfSelect}
        disabled={busy}
        variant="outline"
      />
      <Button
        t18n="learning.reviewAnswers"
        variant="outline"
        onPress={() => setShow(v => !v)}
      />
      {show &&
        attempt.definition.questions.map(q => (
          <LearningQuestion
            key={q.id}
            question={q}
            selected={attempt.answers[q.id]}
            onSelect={() => {}}
            submitted
          />
        ))}
      <Button
        t18n="learning.retake"
        onPress={onRetake}
        variant="outline"
        disabled={!available || busy}
      />
    </Block>
  );
}
