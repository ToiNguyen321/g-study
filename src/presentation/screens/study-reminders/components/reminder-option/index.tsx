import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useUnistyles } from 'react-native-unistyles';
import { validReminderTime } from '@/domain/reminders/reminders';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { Input } from '@/presentation/components/input';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Draft time belongs to this row and survives save failures; the screen owns persisted settings. Native Switch fills the missing shared primitive. */
export function ReminderOption({
  kind,
  enabled,
  time,
  busy,
  onToggle,
  onSave,
}: {
  kind: 'study' | 'review';
  enabled: boolean;
  time: string;
  busy: boolean;
  onToggle: () => void;
  onSave: (time: string) => Promise<boolean>;
}) {
  const { theme } = useUnistyles();
  const [editing, setEditing] = useState(false);
  const [hour, setHour] = useState('');
  const [minute, setMinute] = useState('');
  const [invalid, setInvalid] = useState(false);
  const title: TranslationKey =
    kind === 'study' ? 'reminders.study' : 'reminders.review';
  function edit() {
    setHour(time.slice(0, 2));
    setMinute(time.slice(3));
    setInvalid(false);
    setEditing(true);
  }
  async function save() {
    if (busy) return;
    const next = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
    if (
      !/^\d{1,2}$/.test(hour) ||
      !/^\d{1,2}$/.test(minute) ||
      !validReminderTime(next)
    ) {
      setInvalid(true);
      return;
    }
    if (await onSave(next)) setEditing(false);
  }
  return (
    <Card testID={`reminders.${kind}`}>
      <Block gap="lg">
        <View style={styles.row}>
          <View style={styles.badge}>
            <Icon
              name={kind === 'study' ? 'bookOpen' : 'flashcard'}
              tone="onSelected"
            />
          </View>
          <View style={styles.copy}>
            <Text t18n={title} variant="sectionTitle" />
            <Text
              t18n={
                kind === 'study'
                  ? 'reminders.studyDescription'
                  : 'reminders.reviewDescription'
              }
              tone="secondary"
              variant="bodySmall"
            />
          </View>
          <View style={styles.switchTarget}>
            <Switch
              value={enabled}
              onValueChange={onToggle}
              disabled={busy}
              accessibilityLabel={translate(title)}
              accessibilityHint={translate('reminders.switchHint')}
              trackColor={{
                false: theme.colors.border.control,
                true: theme.colors.action.primary,
              }}
              thumbColor={theme.colors.bg.surface}
              testID={`reminders.${kind}.switch`}
            />
          </View>
        </View>
        {editing ? (
          <Block gap="md">
            <View style={styles.inputs}>
              <View style={styles.field}>
                <Input
                  labelKey="reminders.hour"
                  value={hour}
                  onChangeText={setHour}
                  keyboardType="number-pad"
                  maxLength={2}
                  disabled={busy}
                  testID={`reminders.${kind}.hour`}
                />
              </View>
              <View style={styles.field}>
                <Input
                  labelKey="reminders.minute"
                  value={minute}
                  onChangeText={setMinute}
                  keyboardType="number-pad"
                  maxLength={2}
                  disabled={busy}
                  testID={`reminders.${kind}.minute`}
                />
              </View>
            </View>
            {invalid && (
              <Text
                t18n="reminders.invalidTime"
                tone="error"
                accessibilityRole="alert"
              />
            )}
            <Button
              t18n="reminders.saveTime"
              onPress={() => {
                void save();
              }}
              loading={busy}
              testID={`reminders.${kind}.saveTime`}
            />
            <Button
              t18n="common.cancel"
              variant="outline"
              disabled={busy}
              onPress={() => setEditing(false)}
              testID={`reminders.${kind}.cancelTime`}
            />
          </Block>
        ) : (
          <Pressable
            style={styles.time}
            accessibilityRole="button"
            accessibilityLabel={`${translate('reminders.time')}: ${time}`}
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={edit}
            testID={`reminders.${kind}.time`}
          >
            <Text t18n="reminders.time" tone="secondary" />
            <Text variant="screenTitle">{time}</Text>
            <Icon name="edit" tone="action" size="sm" />
          </Pressable>
        )}
      </Block>
    </Card>
  );
}
