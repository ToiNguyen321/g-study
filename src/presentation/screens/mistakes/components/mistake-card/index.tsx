import { Pressable, View } from 'react-native';

import type { Mistake } from '@/domain/entities/mistake/mistake';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/**
 * Pressable mistake row showing error type badge, snippet, suggested correction, and source metadata.
 */
export function MistakeCard({
  item,
  typeKey,
  sourceKey,
  onPress,
}: {
  item: Mistake;
  typeKey: TranslationKey;
  sourceKey: TranslationKey;
  onPress: (id: string) => void;
}) {
  const typeLabel = translate(typeKey);
  const date = Number.isNaN(Date.parse(item.createdAt))
    ? ''
    : new Date(item.createdAt).toLocaleDateString('vi-VN');
  const metadata = date
    ? `${translate(sourceKey)} · ${item.materialTitle} · ${date}`
    : `${translate(sourceKey)} · ${item.materialTitle}`;

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${typeLabel}${
          item.original ? `: ${item.original}` : ''
        }`}
        onPress={() => onPress(item.id)}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
        testID={`mistakes.item.${item.id}`}
      >
        <View style={styles.topRow}>
          <View style={styles.typeBadge(item.status)}>
            <Text
              variant="caption"
              tone={item.status === 'open' ? 'error' : 'success'}
            >
              {typeLabel}
            </Text>
          </View>
          <Icon name="chevronRight" size="xs" tone="muted" />
        </View>
        {item.original ? (
          <Text variant="body" numberOfLines={2}>
            {item.original}
          </Text>
        ) : null}
        {item.correction ? (
          <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
            {`${translate('mistakes.correction')}: ${item.correction}`}
          </Text>
        ) : null}
        <Text variant="caption" tone="secondary" numberOfLines={1}>
          {metadata}
        </Text>
      </Pressable>
    </View>
  );
}
