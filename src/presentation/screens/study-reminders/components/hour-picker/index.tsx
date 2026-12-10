import { useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import WheelPicker from '@quidone/react-native-wheel-picker';
import { useUnistyles } from 'react-native-unistyles';
import { translate } from '@/locales/i18n';
import type { TranslationKey } from '@/locales/i18n';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { styles } from './styles';

/** Hour-only wheel with a sheet-local draft. Scrolling never persists; only Done commits.
 * Caller supplies the valid range. Content panning is disabled on the host so wheel drags
 * cannot move the sheet. The handle, Back, backdrop and Cancel all discard the draft.
 */
export function ReminderHourPicker({
  value,
  hours,
  labelKey,
  testID,
  onCancel,
  onConfirm,
}: {
  value: number;
  hours: readonly number[];
  labelKey: TranslationKey;
  testID: string;
  onCancel: () => void;
  onConfirm: (hour: number) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [scrolling, setScrolling] = useState(false);
  const { theme } = useUnistyles();
  const { fontScale } = useWindowDimensions();
  const label = (hour: number) =>
    translate('reminders.hourValue').replace(
      '{hour}',
      String(hour).padStart(2, '0'),
    );
  const data = useMemo(() => hours.map(hour => ({ value: hour })), [hours]);
  // Match the hit target and scaled type, keeping the selected row unclipped at large font sizes.
  const itemHeight = Math.max(
    theme.dimensions.minTouchTarget,
    theme.typography.screenTitle.lineHeight * fontScale + theme.spacing.sm,
  );
  return (
    <View style={styles.root} testID={`${testID}.sheet`}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={translate(labelKey)}
        accessibilityValue={{
          min: hours[0],
          max: hours[hours.length - 1],
          now: draft,
          text: label(draft),
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const index =
            hours.indexOf(draft) +
            (nativeEvent.actionName === 'increment' ? 1 : -1);
          if (hours[index] !== undefined) setDraft(hours[index]);
        }}
        testID={`${testID}.adjustable`}
      >
        <View pointerEvents="none" style={styles.selection(itemHeight)} />
        <WheelPicker
          data={data}
          value={draft}
          width="100%"
          itemHeight={itemHeight}
          visibleItemCount={5}
          enableScrollByTapOnItem
          onValueChanged={({ item }) => setDraft(item.value)}
          _onScrollStart={() => setScrolling(true)}
          _onScrollEnd={() => setScrolling(false)}
          renderOverlay={null}
          renderItem={({ item }) => (
            <View style={styles.item}>
              <Text
                variant="screenTitle"
                align="center"
                tone={item.value === draft ? 'primary' : 'secondary'}
                testID={`${testID}.option.${item.value}`}
              >
                {label(item.value)}
              </Text>
            </View>
          )}
          testID={`${testID}.wheel`}
        />
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button
            t18n="common.cancel"
            variant="outline"
            onPress={onCancel}
            testID={`${testID}.cancel`}
          />
        </View>
        <View style={styles.action}>
          <Button
            t18n="reminders.hourDone"
            disabled={scrolling}
            onPress={() => onConfirm(draft)}
            testID={`${testID}.confirm`}
          />
        </View>
      </View>
    </View>
  );
}
