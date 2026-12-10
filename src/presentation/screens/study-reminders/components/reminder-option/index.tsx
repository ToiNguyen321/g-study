import { Switch, View } from 'react-native';
import type { ReactNode } from 'react';
import type { TranslationKey } from '@/locales/i18n';
import type { ReminderDailyLimit } from '@/domain/reminders/reminders';
import { useUnistyles } from 'react-native-unistyles';
import {
  reminderHours,
  reminderWindowLimit,
} from '@/domain/reminders/reminders';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Card } from '@/presentation/components/card';
import { Text } from '@/presentation/components/text';
import { ReminderHourSelect } from '../hour-select';
import { styles } from './styles';

/** Persistent window is owned by the service; constrained selects commit the complete pair atomically.
 * Native Switch fills the missing shared primitive. No local copy of persisted hours or minute keyboard.
 */
export function ReminderOption({
  enabled,
  startHour,
  endHour,
  busy,
  dailyLimit,
  statusKey,
  permissionAction,
  onToggle,
  onSave,
}: {
  enabled: boolean;
  startHour: number;
  endHour: number;
  busy: boolean;
  dailyLimit: ReminderDailyLimit;
  statusKey: TranslationKey;
  permissionAction?: ReactNode;
  onToggle: () => void;
  onSave: (startHour: number, endHour: number) => Promise<boolean>;
}) {
  const { theme } = useUnistyles();
  const limit = reminderWindowLimit(startHour, endHour, dailyLimit);
  const limitLabel = translate(
    limit === 1 ? 'reminders.automaticSingle' : 'reminders.automaticLimit',
  ).replace('{count}', String(limit));
  return (
    <Card testID="reminders.study">
      <Block gap="lg">
        <View style={styles.row}>
          <View style={styles.copy}>
            <Text t18n="reminders.study" variant="sectionTitle" />
            <Text
              t18n={statusKey}
              tone="secondary"
              variant="bodySmall"
              testID="reminders.status"
            />
          </View>
          <View style={styles.switchTarget}>
            <Switch
              value={enabled}
              onValueChange={onToggle}
              disabled={busy}
              accessibilityLabel={translate('reminders.study')}
              accessibilityHint={translate('reminders.switchHint')}
              trackColor={{
                false: theme.colors.border.control,
                true: theme.colors.action.primary,
              }}
              thumbColor={theme.colors.bg.surface}
              testID="reminders.study.switch"
            />
          </View>
        </View>
        {permissionAction}
        {enabled && (
          <Block gap="md">
            <Text t18n="reminders.window" variant="label" />
            <ReminderHourSelect
              labelKey="reminders.startHour"
              value={startHour}
              hours={reminderHours.filter(hour => hour <= endHour)}
              disabled={busy}
              onSelect={hour => {
                onSave(hour, endHour);
              }}
              testID="reminders.study.startHour"
            />
            <ReminderHourSelect
              labelKey="reminders.endHour"
              value={endHour}
              hours={reminderHours.filter(hour => hour >= startHour)}
              disabled={busy}
              onSelect={hour => {
                onSave(startHour, hour);
              }}
              testID="reminders.study.endHour"
            />
            <Text
              testID="reminders.automaticLimit"
              variant="bodySmall"
              tone="secondary"
            >
              {limitLabel}
            </Text>
          </Block>
        )}
      </Block>
    </Card>
  );
}
