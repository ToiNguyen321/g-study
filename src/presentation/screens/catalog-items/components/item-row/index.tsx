import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { Pressable, View } from 'react-native';
import type { CatalogEntry } from '@/domain/remote-updates/catalog';
import { Text } from '@/presentation/components/text';
import { Icon } from '@/presentation/components/icon';
import { translate } from '@/locales/i18n';
import { styles } from './styles';

/** Row press and trailing transfer action are siblings, so downloading never opens a detail. */
export function CatalogItemRow({
  item,
  onOpen,
  onDownload,
  online,
}: {
  item: CatalogEntry;
  onOpen: () => void;
  onDownload: () => void;
  online: boolean | null;
}) {
  const label =
    item.status === 'downloaded'
      ? 'updates.downloaded'
      : item.status === 'update'
      ? 'updates.updated'
      : 'updates.new';
  return (
    <View style={styles.row}>
      <Pressable
        style={styles.content}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${translate(label)}`}
        onPress={onOpen}
        testID={`learning.${item.kind}.${item.id}`}
      >
        <Text variant="caption" tone="secondary">{`${
          item.level
        } · ${item.topicIds.map(learningTopicLabel).join(', ')}`}</Text>
        <Text variant="cardTitle">{item.title}</Text>
        <Text variant="caption" tone="secondary">{`${item.count} ${translate(
          item.kind === 'deck' ? 'downloads.entries' : 'learning.wordCount',
        )} · ${translate(label)}${
          item.remote
            ? ` · ${item.remote.download.byteLength.toLocaleString()} B`
            : ''
        }`}</Text>
        {item.retired && <Text t18n="downloads.retired" variant="caption" />}
        {online === false && item.status !== 'downloaded' && (
          <Text t18n="downloads.offline" variant="caption" />
        )}
      </Pressable>
      {item.status === 'downloaded' ? (
        <View style={styles.trailing}>
          <Icon name="check" tone="success" />
        </View>
      ) : (
        <Pressable
          style={styles.trailing}
          accessibilityRole="button"
          disabled={online === false}
          accessibilityState={{ disabled: online === false }}
          accessibilityLabel={`${translate(label)}: ${item.title}`}
          onPress={onDownload}
          testID={`learning.download.${item.key}`}
        >
          <Icon name="download" />
        </Pressable>
      )}
    </View>
  );
}
