import { Pressable, View } from 'react-native';

import type { SpeakingAttempt } from '@/domain/entities/speaking/speaking';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

/** Open an immutable submitted recording. No guessed score is shown for an unassessed attempt. */
export function SpeakingAttemptHistory({
  attempts,
  disabled,
  onOpen,
}: {
  attempts: readonly SpeakingAttempt[];
  disabled: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <Block gap="sm">
      {attempts.map(attempt => {
        const label = translate(`speaking.mode.${attempt.mode}`);
        const date = new Date(attempt.createdAt).toLocaleString('vi-VN');
        return (
          <Pressable
            key={attempt.id}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${date}`}
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onOpen(attempt.id)}
            testID="speaking.history.item"
            style={({ pressed }) => [
              styles.row,
              pressed && styles.pressed,
              disabled && styles.disabled,
            ]}
          >
            <View style={styles.icon}>
              <Icon name="microphone" tone="action" />
            </View>
            <View style={styles.text}>
              <Text variant="label">{label}</Text>
              <Text tone="secondary" variant="caption">{`${date} · ${(
                attempt.asset.durationMs / 1000
              ).toFixed(1)} s`}</Text>
              <Text variant="bodySmall" numberOfLines={2}>
                {attempt.referenceText}
              </Text>
            </View>
            <Icon name="chevronRight" size="sm" tone="secondary" />
          </Pressable>
        );
      })}
    </Block>
  );
}
