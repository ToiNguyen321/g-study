import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/**
 * Compact one-tap Flashcard summary banner displayed at the top of the Vocabulary list.
 * Shows real due and total card counts for the active scope before navigating to Review.
 */
export function VocabularyStudyBar({
  scopeTitle,
  dueCount,
  totalCount,
  onPress,
}: {
  scopeTitle?: string;
  dueCount: number;
  totalCount: number;
  onPress: () => void;
}) {
  const title = scopeTitle ?? translate('vocabulary.reviewHeadline');
  const subtitle =
    totalCount > 0
      ? `${dueCount} ${translate(
          'review.stats.due',
        )} · ${totalCount} ${translate('review.cardCount')}`
      : translate('vocabulary.noMeaning');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${translate(
        'vocabulary.studyList',
      )}: ${title}. ${subtitle}`}
      onPress={onPress}
      style={({ pressed }) => [styles.banner, pressed && styles.pressed]}
      testID="vocabulary.studyList"
    >
      <View style={styles.iconBadge}>
        <Icon name="flashcard" size="sm" tone="action" />
      </View>
      <View style={styles.body}>
        <Text variant="cardTitle" tone="onSelected">
          {title}
        </Text>
        <Text variant="bodySmall" tone="onSelected">
          {subtitle}
        </Text>
      </View>
      <Icon name="chevronRight" size="sm" tone="onSelected" />
    </Pressable>
  );
}
