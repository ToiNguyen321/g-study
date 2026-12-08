import { View } from 'react-native';
import { Button } from '@/presentation/components/button';
import { Icon } from '@/presentation/components/icon';
import { Text } from '@/presentation/components/text';
import { slideCount } from '../../slides';
import { styles } from '../../styles';

/** Fixed controls remain usable while the slide content scrolls at large font sizes. */
export function SlideFooter({
  page,
  busy,
  error,
  move,
  finish,
}: {
  page: number;
  busy: boolean;
  error: boolean;
  move: (delta: number) => void;
  finish: (sample: boolean) => Promise<void>;
}) {
  const last = page === slideCount - 1;
  return (
    <View style={styles.footer}>
      {error && (
        <Text t18n="onboarding.error" tone="error" accessibilityRole="alert" />
      )}
      <View style={styles.actions} testID="onboarding.actions">
        <View
          style={[styles.backAction, page === 0 && styles.hiddenAction]}
          pointerEvents={page === 0 ? 'none' : 'auto'}
          accessibilityElementsHidden={page === 0}
          importantForAccessibility={
            page === 0 ? 'no-hide-descendants' : 'auto'
          }
        >
          <Button
            t18n="common.back"
            variant="ghost"
            disabled={busy || page === 0}
            onPress={() => move(-1)}
            testID={page > 0 ? 'onboarding.back' : undefined}
          />
        </View>
        <View style={styles.primarySlot}>
          {/* The final label reserves its natural height on every page, including
              large fonts. Hidden controls never receive touches or accessibility. */}
          <View
            style={[styles.finalAction, !last && styles.hiddenAction]}
            pointerEvents={last ? 'auto' : 'none'}
            accessibilityElementsHidden={!last}
            importantForAccessibility={last ? 'auto' : 'no-hide-descendants'}
          >
            <Button
              t18n="onboarding.prepare"
              onPress={() => {
                finish(true);
              }}
              loading={busy && last}
              disabled={busy || !last}
              testID={last ? 'onboarding.try' : undefined}
            />
          </View>
          {!last && (
            <View style={styles.nextPosition}>
              <View style={styles.roundAction}>
                <Button
                  t18n="onboarding.next"
                  iconOnly
                  icon={<Icon name="chevronRight" size="sm" tone="onPrimary" />}
                  onPress={() => move(1)}
                  disabled={busy}
                  testID="onboarding.next"
                />
              </View>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}
