import { Block } from '@/presentation/components/block';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { useDailyEnglish } from '@/presentation/features/daily-english/use-daily-english';
import { View } from 'react-native';
import { styles } from './styles';

/** Read-only bilingual daily sentence. Home always shows both texts and exposes no hide/save actions. */
export function DailyEnglishCard() {
  const m = useDailyEnglish();
  const snapshot = m.data?.snapshot;
  if (!snapshot) return null;
  return (
    <View style={styles.section} testID="dailyEnglish.card">
      <View style={styles.header}>
        <View style={styles.title}>
          <Icon name="quote" tone="action" size="sm" />
          <Text
            t18n="dailyEnglish.homeTitle"
            tone="action"
            variant="bodySmall"
          />
        </View>
        {/* {snapshot.level && (
          <Text tone="secondary" variant="bodySmall">
            {snapshot.level}
          </Text>
        )} */}
      </View>
      <Block gap="xs">
        <Text
          variant="cardTitle"
          accessibilityLanguage="en-US"
          testID="dailyEnglish.text"
        >
          {snapshot.text}
        </Text>
        <Text
          accessibilityLanguage="vi-VN"
          variant="caption"
          tone="secondary"
          testID="dailyEnglish.translation"
        >
          {snapshot.translation}
        </Text>
      </Block>
    </View>
  );
}
