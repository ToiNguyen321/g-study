import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

function formatTime(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Displays native playback time and supports both touch and accessibility seeking. */
export function PlaybackTimeline({
  elapsed,
  duration,
  onSeek,
}: {
  elapsed: number;
  duration: number;
  onSeek: (positionMs: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const position = Math.min(Math.max(elapsed, 0), duration);
  const fraction = duration > 0 ? position / duration : 0;
  const time = `${formatTime(position)} / ${formatTime(duration)}`;
  return (
    <>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel={translate('sampleAudio.timeline')}
        accessibilityValue={{
          min: 0,
          max: duration,
          now: position,
          text: time,
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onSeek(
            position +
              (nativeEvent.actionName === 'increment' ? 10_000 : -10_000),
          )
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onPress={({ nativeEvent }) => {
          if (width > 0)
            onSeek(Math.round((nativeEvent.locationX / width) * duration));
        }}
        style={styles.timelineHitTarget}
        testID="reader.audio.material.timeline"
      >
        <View style={styles.timelineTrack} pointerEvents="none">
          <View style={styles.timelineFill(fraction)} />
        </View>
      </Pressable>
      <Text variant="caption" tone="secondary">
        {time}
      </Text>
    </>
  );
}
