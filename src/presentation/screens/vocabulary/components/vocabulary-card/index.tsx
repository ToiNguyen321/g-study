import { Text as NativeText, Pressable, View } from 'react-native';

import type { WordSummary } from '@/domain/entities/vocabulary/vocabulary';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { vocabularyStatusLabels } from '@/presentation/components/vocabulary-editor/labels';

import { styles } from './styles';

/**
 * Pressable Vocabulary list card showing the term, learning status badge, and meaning preview.
 */
export function VocabularyCard({
  item,
  onPress,
}: {
  item: WordSummary;
  onPress: (vocabularyId: string) => void;
}) {
  const statusLabel = translate(vocabularyStatusLabels[item.status]);

  return (
    <View style={styles.card} testID={`vocabulary.entry.${item.id}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${item.surfaceForm} · ${statusLabel}`}
        onPress={() => onPress(item.id)}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
        testID="vocabulary.open"
      >
        <View style={styles.topRow}>
          <View style={styles.termWrap}>
            <Text variant="cardTitle" numberOfLines={2}>
              {item.surfaceForm}
            </Text>
          </View>
          <View style={styles.trailing}>
            <View style={styles.statusBadge(item.status)}>
              <NativeText style={styles.statusText(item.status)}>
                {statusLabel}
              </NativeText>
            </View>
            <Icon name="chevronRight" size="xs" tone="muted" />
          </View>
        </View>
        {item.firstMeaning ? (
          <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
            {item.firstMeaning}
          </Text>
        ) : (
          <Text
            variant="bodySmall"
            tone="secondary"
            t18n="vocabulary.noMeaning"
          />
        )}
        {item.senseCount > 1 && (
          <Text variant="caption" tone="secondary">{`${
            item.senseCount
          } ${translate('vocabulary.meaningCount')}`}</Text>
        )}
      </Pressable>
    </View>
  );
}
