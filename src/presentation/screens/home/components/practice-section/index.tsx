import { Pressable, View } from 'react-native';

import type { RecentAttemptItem } from '@/domain/entities/dashboard/dashboard';
import type { TranslationKey } from '@/locales/i18n';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import type { IconName } from '@/presentation/components/icon';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

const attemptLabels = {
  translation: 'mistakes.source.translation',
  dictation: 'mistakes.source.dictation',
  speaking: 'mistakes.source.speaking',
} as const satisfies Record<RecentAttemptItem['type'], TranslationKey>;

const attemptIcons = {
  translation: 'translate',
  dictation: 'listening',
  speaking: 'microphone',
} as const satisfies Record<RecentAttemptItem['type'], IconName>;

function PracticeRow({
  title,
  detail,
  icon,
  onPress,
  testID,
}: {
  title: string;
  detail?: string;
  icon: IconName;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${title} · ${detail}` : title}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={testID}
    >
      <View style={styles.badge}>
        <Icon name={icon} size="sm" tone="onSelected" />
      </View>
      <View style={styles.text}>
        <Text variant="cardTitle">{title}</Text>
        {detail && (
          <Text variant="bodySmall" tone="secondary">
            {detail}
          </Text>
        )}
      </View>
      <Icon name="chevronRight" size="xs" tone="muted" />
    </Pressable>
  );
}

/** Offers modes for the current reading and links to submitted attempts. */
export function PracticeSection({
  readingTitle,
  recentAttempts,
  onChooseReading,
  onTranslate,
  onListen,
  onSpeak,
  onOpenAttempt,
}: {
  readingTitle?: string;
  recentAttempts: RecentAttemptItem[];
  onChooseReading: () => void;
  onTranslate: () => void;
  onListen: () => void;
  onSpeak: () => void;
  onOpenAttempt: (id: string) => void;
}) {
  return (
    <Block gap="md">
      <Text
        t18n="practice.title"
        variant="sectionTitle"
        accessibilityRole="header"
      />
      <Card>
        <Block gap="sm">
          {readingTitle !== undefined ? (
            <>
              <Text variant="bodySmall" tone="secondary">
                {`${translate('today.practiceReading')} `}
                <Text variant="cardTitle" tone="primary">
                  {readingTitle}
                </Text>
              </Text>
              <PracticeRow
                title={translate('practice.mode.translation')}
                icon="translate"
                onPress={onTranslate}
                testID="today.quick.translation"
              />
              <PracticeRow
                title={translate('practice.mode.listening')}
                icon="listening"
                onPress={onListen}
                testID="today.quick.listening"
              />
              <PracticeRow
                title={translate('practice.mode.speaking')}
                icon="microphone"
                onPress={onSpeak}
                testID="today.quick.speaking"
              />
            </>
          ) : (
            <PracticeRow
              title={translate('today.chooseReading')}
              icon="practice"
              onPress={onChooseReading}
              testID="today.quick.chooseReading"
            />
          )}
        </Block>
      </Card>
      <Block gap="sm">
        <Text t18n="today.recent" variant="label" accessibilityRole="header" />
        {recentAttempts.length ? (
          <Card>
            <Block gap="sm">
              {recentAttempts.map(item => (
                <PracticeRow
                  key={item.id}
                  title={item.materialTitle}
                  detail={`${translate(attemptLabels[item.type])} · ${new Date(
                    item.updatedAt,
                  ).toLocaleDateString('vi-VN')}`}
                  icon={attemptIcons[item.type]}
                  onPress={() => onOpenAttempt(item.id)}
                  testID={`today.recent.${item.id}`}
                />
              ))}
            </Block>
          </Card>
        ) : (
          <Text t18n="today.recentEmpty" variant="bodySmall" tone="secondary" />
        )}
      </Block>
    </Block>
  );
}
