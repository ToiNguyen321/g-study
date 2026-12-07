import { View, useWindowDimensions } from 'react-native';

import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

function Metric({
  label,
  value,
  name,
  stacked,
}: {
  label: TranslationKey;
  value: number;
  name: 'due' | 'active';
  stacked: boolean;
}) {
  return (
    <View
      style={[styles.metric, !stacked && styles.metricColumn]}
      testID={`today.metric.${name}`}
    >
      <Text t18n={label} variant="label" tone="secondary" />
      <Text variant="display" testID={`today.${name}.value`}>
        {String(value)}
      </Text>
    </View>
  );
}

/** Keeps the review entry beside the dashboard's real card and word counts. */
export function VocabularySection({
  dueCount,
  activeCount,
  onReview,
  onImport,
}: {
  dueCount: number;
  activeCount: number;
  onReview: () => void;
  onImport?: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= 1.5;

  return (
    <Block gap="sm">
      <Text
        t18n="vocabulary.title"
        variant="sectionTitle"
        accessibilityRole="header"
      />
      <Card>
        <Block gap="md">
          <View style={[styles.metrics, stacked && styles.stacked]}>
            <Metric
              label="today.dueCount"
              value={dueCount}
              name="due"
              stacked={stacked}
            />
            <Metric
              label="today.activeWords"
              value={activeCount}
              name="active"
              stacked={stacked}
            />
          </View>
          <Button
            t18n="practice.mode.review"
            variant={dueCount > 0 ? 'secondary' : 'outline'}
            icon={
              <Icon
                name="flashcard"
                size="sm"
                tone={dueCount > 0 ? 'onSelected' : 'action'}
              />
            }
            onPress={onReview}
            testID="today.quick.review"
          />
          {onImport && (
            <Button
              t18n="import.title"
              variant="outline"
              onPress={onImport}
              testID="today.import"
            />
          )}
        </Block>
      </Card>
    </Block>
  );
}
