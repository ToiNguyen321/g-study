import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Displays native playback time on an iOS-style scrubber and supports touch/a11y seeking. */
export function PlaybackTimeline({
  elapsed,
  duration,
  disabled,
  onSeek,
}: {
  elapsed: number;
  duration?: number;
  disabled: boolean;
  onSeek: (positionMs: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const total = duration ?? 0;
  const position = Math.min(Math.max(elapsed, 0), total);
  const percent =
    total > 0 ? Math.min(100, Math.round((position / total) * 100)) : 0;
  const elapsedLabel = duration === undefined ? '–:––' : formatTime(position);
  const totalLabel = duration === undefined ? '–:––' : formatTime(duration);
  const time = `${elapsedLabel} / ${totalLabel}`;
  return (
    <View style={styles.timelineWrap}>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={translate('sampleAudio.timeline')}
        accessibilityState={{ disabled }}
        disabled={disabled}
        accessibilityValue={{
          min: 0,
          max: total,
          now: position,
          text: time,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (disabled) return;
          onSeek(
            position +
              (nativeEvent.actionName === 'increment' ? 10_000 : -10_000),
          );
        }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onPress={({ nativeEvent }) => {
          if (!disabled && width > 0)
            onSeek(Math.round((nativeEvent.locationX / width) * total));
        }}
        style={styles.timelineHitTarget}
        testID="reader.audio.material.timeline"
      >
        <View style={styles.scrubberTrackWrap} pointerEvents="none">
          <View style={styles.timelineTrack}>
            <View style={styles.timelineFill(percent)} />
          </View>
          <View style={styles.scrubberThumb(percent, disabled)} />
        </View>
      </Pressable>
      <View style={styles.timeRow}>
        <Text variant="caption" tone="secondary">
          {elapsedLabel}
        </Text>
        <Text variant="caption" tone="secondary">
          {totalLabel}
        </Text>
      </View>
    </View>
  );
}
