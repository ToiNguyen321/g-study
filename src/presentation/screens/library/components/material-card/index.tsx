import { Pressable, View } from 'react-native';

import type { MaterialSummary } from '@/domain/entities/material/material';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

function formatUpdatedDate(iso: string): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) {
    return '';
  }
  return new Date(parsed).toLocaleDateString('vi-VN');
}

/**
 * Displays a single Library material card.
 * Tapping the card opens the Reader (or actions when archived); the trailing
 * overflow button is an independent sibling so it never triggers row navigation.
 */
export function MaterialCard({
  item,
  disabled = false,
  onOpenReader,
  onOpenActions,
}: {
  item: MaterialSummary;
  disabled?: boolean;
  onOpenReader: (materialId: string) => void;
  onOpenActions: (item: MaterialSummary) => void;
}) {
  const formattedDate = formatUpdatedDate(item.updatedAt);
  const metaText = item.archived
    ? formattedDate
      ? `${translate('library.archived')} · ${formattedDate}`
      : translate('library.archived')
    : formattedDate
    ? `${translate('library.updatedPrefix')} ${formattedDate}`
    : '';

  return (
    <View style={styles.card} testID={`library.item.${item.id}`}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            item.archived
              ? `${item.title}. ${translate('library.moreActions')}`
              : `${item.title}. ${translate('library.read')}`
          }
          disabled={disabled}
          accessibilityState={{ disabled }}
          onPress={() =>
            item.archived ? onOpenActions(item) : onOpenReader(item.id)
          }
          style={({ pressed }) => [
            styles.mainPress,
            pressed && !disabled && styles.mainPressed,
          ]}
          testID={
            item.archived
              ? `library.openActions.${item.id}`
              : `library.read.${item.id}`
          }
        >
          <View style={styles.mainContent}>
            <View style={styles.titleRow}>
              <View
                style={[
                  styles.bookBadge,
                  item.archived && styles.archivedBadge,
                ]}
              >
                <Icon
                  name={item.archived ? 'archive' : 'bookOpen'}
                  tone={item.archived ? 'secondary' : 'onSelected'}
                />
              </View>
              <View style={styles.titleCopy}>
                <Text variant="sectionTitle" numberOfLines={2}>
                  {item.title}
                </Text>
                {item.tags.length > 0 && (
                  <View style={styles.tagsRow}>
                    {item.tags.slice(0, 3).map(tag => (
                      <View key={tag} style={styles.tagChip}>
                        <Text
                          variant="caption"
                          tone="secondary"
                          numberOfLines={1}
                        >
                          {tag}
                        </Text>
                      </View>
                    ))}
                    {item.tags.length > 3 && (
                      <Text variant="caption" tone="secondary">{`+${
                        item.tags.length - 3
                      }`}</Text>
                    )}
                  </View>
                )}
              </View>
            </View>
            {(metaText.length > 0 || !item.archived) && (
              <View style={styles.metaRow}>
                {metaText.length > 0 ? (
                  <Text variant="caption" tone="secondary">
                    {metaText}
                  </Text>
                ) : (
                  <View />
                )}
                {!item.archived && (
                  <View
                    style={styles.readCue}
                    importantForAccessibility="no-hide-descendants"
                  >
                    <Text variant="label" tone="action">
                      {translate('library.read')}
                    </Text>
                    <Icon name="chevronRight" size="xs" tone="action" />
                  </View>
                )}
              </View>
            )}
          </View>
        </Pressable>
        <View style={styles.menuWrap}>
          <IconButton
            icon="more"
            labelKey="library.moreActions"
            disabled={disabled}
            onPress={() => onOpenActions(item)}
            testID={`library.menu.${item.id}`}
          />
        </View>
      </View>
    </View>
  );
}
