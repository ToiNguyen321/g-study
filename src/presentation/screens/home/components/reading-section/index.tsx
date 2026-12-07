import { View } from 'react-native';

import type { ContinueReadingSummary } from '@/domain/entities/dashboard/dashboard';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

type ReadingSectionProps = {
  reading: ContinueReadingSummary | null;
  sampleBusy: boolean;
  sampleError: boolean;
  onResume: () => void;
  onOpenSample: () => Promise<void>;
  onAddReading: () => void;
};

/** Shows saved reading progress or the actions for starting a reading. */
export function ReadingSection({
  reading,
  sampleBusy,
  sampleError,
  onResume,
  onOpenSample,
  onAddReading,
}: ReadingSectionProps) {
  if (!reading) {
    return (
      <Card testID="today.empty">
        <Block gap="md">
          <View style={styles.badge}>
            <Icon name="bookOpen" tone="onSelected" />
          </View>
          <Block gap="xs">
            <Text
              t18n="today.startReading"
              variant="screenTitle"
              accessibilityRole="header"
            />
            <Text t18n="today.startDescription" tone="secondary" />
          </Block>
          {sampleError && (
            <Text
              t18n="onboarding.error"
              tone="error"
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            />
          )}
          <Button
            t18n="onboarding.try"
            onPress={() => void onOpenSample()}
            loading={sampleBusy}
            testID="today.sample"
          />
          <Button
            t18n="today.addReading"
            variant="outline"
            onPress={onAddReading}
            testID="today.addReading"
          />
        </Block>
      </Card>
    );
  }

  const { materialTitle, sentenceNumber, totalSentences } = reading;
  const percent = Math.min(
    100,
    Math.round((sentenceNumber / Math.max(1, totalSentences)) * 100),
  );
  const position = `${translate(
    'reader.sentence',
  )} ${sentenceNumber}/${totalSentences}`;

  return (
    <Card testID="today.continue.card">
      <Block gap="md">
        <View style={styles.badge}>
          <Icon name="bookOpen" tone="onSelected" />
        </View>
        <Block gap="xs">
          <Text
            t18n="today.continue"
            variant="label"
            tone="action"
            accessibilityRole="header"
          />
          <Text variant="screenTitle">{materialTitle}</Text>
          <Text tone="secondary" variant="bodySmall">
            {position}
          </Text>
        </Block>
        <View
          style={styles.progressTrack}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <View style={styles.progressFill(percent)} />
        </View>
        <Button t18n="today.resume" onPress={onResume} testID="today.resume" />
      </Block>
    </Card>
  );
}
