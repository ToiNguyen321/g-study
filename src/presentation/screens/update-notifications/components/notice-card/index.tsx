import type { UpdateNotice } from '@/domain/remote-updates/notices';
import type { SupportedLocale } from '@/locales/i18n';
import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { noticeIcons } from '@/presentation/features/remote-updates/notice-appearance';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** A whole-row target with persistent read state; no delete/dismiss action is offered in the inbox. */
export function NoticeCard({
  notice,
  locale,
  onOpen,
}: {
  notice: UpdateNotice;
  locale: SupportedLocale;
  onOpen: () => void;
}) {
  const copy = notice[locale];
  return (
    <View testID={`updates.notice.${notice.id}`}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${copy.title}. ${copy.message}. ${translate(
          notice.read ? 'updates.read' : 'updates.unread',
          locale,
        )}`}
        testID={`updates.notice.open.${notice.id}`}
        style={({ pressed }) => [
          styles.row,
          !notice.read && styles.unread,
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.badge, !notice.read && styles.unreadBadge]}>
          <Icon
            name={noticeIcons[notice.kind]}
            tone={notice.read ? 'secondary' : 'onSelected'}
            size="sm"
          />
        </View>
        <View style={styles.copy}>
          <Text variant="label">{copy.title}</Text>
          <Text variant="bodySmall" tone="secondary">
            {copy.message}
          </Text>
          <View style={styles.meta}>
            {!notice.read ? (
              <View style={styles.status}>
                <Text
                  t18n="updates.unread"
                  variant="caption"
                  tone="onSelected"
                />
              </View>
            ) : (
              <Text t18n="updates.read" variant="caption" tone="secondary" />
            )}
          </View>
        </View>
        <View style={styles.arrow}>
          <Icon name="chevronRight" size="xs" tone="secondary" />
        </View>
      </Pressable>
    </View>
  );
}
