import { Text as NativeText, Pressable, View } from 'react-native';
import type { WordSummary } from '@/domain/entities/vocabulary/vocabulary';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import {
  vocabularyStatusLabels,
  vocabularyTypeLabels,
} from '@/presentation/components/vocabulary-editor/labels';
import { styles } from './styles';

/** Word title and meaning get the full line; status moves to the metadata footer to accommodate long phrases. */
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
            <Text variant="sectionTitle" numberOfLines={2}>
              {item.surfaceForm}
            </Text>
          </View>
          <Icon name="chevronRight" size="sm" tone="action" />
        </View>
        {item.firstMeaning ? (
          <Text variant="body" tone="secondary" numberOfLines={2}>
            {item.firstMeaning}
          </Text>
        ) : (
          <Text
            variant="bodySmall"
            tone="secondary"
            t18n="vocabulary.noMeaning"
          />
        )}
        <View style={styles.footer}>
          <View style={styles.statusBadge(item.status)}>
            {/* Native Text maps the existing vocabulary foreground/background pair; shared Text has no status-specific tone. */}
            <NativeText style={styles.statusText(item.status)}>
              {statusLabel}
            </NativeText>
          </View>
          <Text
            t18n={vocabularyTypeLabels[item.type]}
            variant="caption"
            tone="secondary"
          />
          {item.senseCount > 1 && (
            <Text variant="caption" tone="secondary">{`${
              item.senseCount
            } ${translate('vocabulary.meaningCount')}`}</Text>
          )}
        </View>
      </Pressable>
    </View>
  );
}
