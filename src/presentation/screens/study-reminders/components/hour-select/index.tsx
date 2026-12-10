import { useEffect, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { Pressable, View } from 'react-native';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';
import { ReminderHourPicker } from '../hour-picker';
import { styles } from './styles';

/** Screen-local select; caller supplies only valid hours for the opposite endpoint.
 * Draft selection lives in the wheel sheet; blur/unmount/disable dismisses without a commit.
 */
export function ReminderHourSelect({
  labelKey,
  value,
  hours,
  disabled,
  onSelect,
  testID,
}: {
  labelKey: TranslationKey;
  value: number;
  hours: readonly number[];
  disabled: boolean;
  onSelect: (hour: number) => void;
  testID: string;
}) {
  const focused = useIsFocused();
  const { showBottomSheet } = useOverlays();
  const sheet = useRef<OverlayHandle | null>(null);
  const hourLabel = (hour: number) =>
    translate('reminders.hourValue').replace(
      '{hour}',
      String(hour).padStart(2, '0'),
    );
  useEffect(() => {
    if (disabled || !focused) sheet.current?.dismiss();
    return () => sheet.current?.dismiss();
  }, [disabled, focused]);
  function open() {
    if (disabled) return;
    sheet.current = showBottomSheet(
      ({ dismiss }) => (
        <ReminderHourPicker
          value={value}
          hours={hours}
          labelKey={labelKey}
          testID={testID}
          onCancel={dismiss}
          onConfirm={hour => {
            dismiss();
            onSelect(hour);
          }}
        />
      ),
      { titleKey: labelKey, enableContentPanningGesture: false },
    );
  }
  return (
    <Pressable
      style={styles.select}
      onPress={open}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${translate(labelKey)}: ${hourLabel(value)}`}
      accessibilityState={{ disabled }}
      testID={testID}
    >
      <View style={styles.copy}>
        <Text t18n={labelKey} variant="bodySmall" tone="secondary" />
        <Text variant="label">{hourLabel(value)}</Text>
      </View>
      <Icon
        name="chevronRight"
        tone={disabled ? 'secondary' : 'action'}
        size="sm"
      />
    </Pressable>
  );
}
