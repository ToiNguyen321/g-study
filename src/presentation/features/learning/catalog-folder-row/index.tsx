import { Pressable, View } from 'react-native';
import type { CatalogFolder } from './types';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { learningTopicLabel } from '@/presentation/features/learning/topic-label';
import { translate } from '@/locales/i18n';
import { styles } from './styles';
/** A level/topic entry displays actual counts without loading any item body. Empty folders remain visibly disabled. */
export function CatalogFolderRow({
  folder,
  kind,
  recommended,
  onOpen,
}: {
  folder: CatalogFolder;
  kind: 'lesson' | 'deck';
  recommended: boolean;
  onOpen: () => void;
}) {
  const label =
    folder.folderType === 'level'
      ? folder.level!
      : folder.topic
      ? learningTopicLabel(folder.topic)
      : translate('catalog.allItems');
  const detail = `${folder.count} ${translate(
    kind === 'lesson' ? 'downloads.lessonsShort' : 'downloads.decksShort',
  )} · ${folder.downloaded} ${translate('updates.downloaded')}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}`}
      accessibilityState={{ disabled: folder.count === 0 }}
      disabled={folder.count === 0}
      onPress={onOpen}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`catalog.folder.${
        folder.folderType === 'level'
          ? `level.${folder.level}`
          : folder.folderType === 'all'
          ? 'all'
          : `topic.${folder.topic}`
      }`}
    >
      <View style={styles.icon}>
        <Icon name="folder" tone="onSelected" />
      </View>
      <View style={styles.copy}>
        <Text variant="cardTitle">{label}</Text>
        <Text variant="bodySmall" tone="secondary">
          {detail}
        </Text>
        {recommended && (
          <Text t18n="catalog.yourLevel" variant="caption" tone="action" />
        )}
      </View>
      <Icon name="chevronRight" tone="muted" size="xs" />
    </Pressable>
  );
}
