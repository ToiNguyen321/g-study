import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, View } from 'react-native';

import {
  clampPlaybackSpeed,
  formatPlaybackSpeed,
  playbackSpeedMax,
  playbackSpeedMin,
  playbackSpeedPresets,
  playbackSpeedStep,
} from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';

import { styles } from './styles';

const speedTickCount =
  Math.round((playbackSpeedMax - playbackSpeedMin) / playbackSpeedStep) + 1;
const speedTicks = Array.from({ length: speedTickCount }, (_, index) =>
  Number((playbackSpeedMax - index * playbackSpeedStep).toFixed(2)),
);

/**
 * YouTube-inspired vertical playback speed selector supporting 0.05x steps in [0.75, 1.5],
 * +/- fine adjustment buttons, and quick preset pills.
 * Owns its scroll viewport so vertical drags lock scrolling until release/cancel.
 * Popup callers must use `scroll: false` to avoid a competing outer scroll view.
 */
export function PlaybackSpeedPicker({
  initialSpeed,
  onChange,
}: {
  initialSpeed: number;
  onChange: (speed: number) => void;
}) {
  const [speed, setSpeed] = useState(() => clampPlaybackSpeed(initialSpeed));
  const [dragging, setDragging] = useState(false);
  const trackHeight = useRef(0);
  const grantY = useRef(0);
  const lastEmitted = useRef(speed);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const normalized = clampPlaybackSpeed(initialSpeed);
    setSpeed(normalized);
    lastEmitted.current = normalized;
  }, [initialSpeed]);

  function commitSpeed(candidate: number) {
    const snapped = clampPlaybackSpeed(candidate);
    setSpeed(snapped);
    if (snapped !== lastEmitted.current) {
      lastEmitted.current = snapped;
      onChangeRef.current(snapped);
    }
  }

  function commitFromY(y: number) {
    const height = trackHeight.current;
    if (height <= 0) return;
    const fraction = Math.min(1, Math.max(0, 1 - y / height));
    commitSpeed(
      playbackSpeedMin + fraction * (playbackSpeedMax - playbackSpeedMin),
    );
  }

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: event => {
          setDragging(true);
          grantY.current = event.nativeEvent.locationY;
          commitFromY(grantY.current);
        },
        onPanResponderMove: (_event, gestureState) => {
          commitFromY(grantY.current + gestureState.dy);
        },
        onPanResponderRelease: () => setDragging(false),
        onPanResponderTerminate: () => setDragging(false),
      }),
    // Only uses refs and pure state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const percent = Math.round(
    ((speed - playbackSpeedMin) / (playbackSpeedMax - playbackSpeedMin)) * 100,
  );
  const atMin = speed <= playbackSpeedMin;
  const atMax = speed >= playbackSpeedMax;

  return (
    <ScrollView
      style={styles.viewport}
      scrollEnabled={!dragging}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustsScrollIndicatorInsets={false}
      testID="playbackSpeed.scroll"
    >
      <View style={styles.root}>
        <View style={styles.sliderColumn}>
          <Text variant="caption" tone="secondary">
            {formatPlaybackSpeed(playbackSpeedMax)}
          </Text>
          <View
            {...panResponder.panHandlers}
            // Lock on touch-down, before native scrolling can claim the first vertical move.
            onTouchStart={() => setDragging(true)}
            onTouchEnd={() => setDragging(false)}
            onTouchCancel={() => setDragging(false)}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={translate('sampleAudio.speed')}
            accessibilityValue={{
              min: Math.round(playbackSpeedMin * 100),
              max: Math.round(playbackSpeedMax * 100),
              now: Math.round(speed * 100),
              text: formatPlaybackSpeed(speed),
            }}
            accessibilityActions={[
              { name: 'increment' },
              { name: 'decrement' },
            ]}
            onAccessibilityAction={({ nativeEvent }) =>
              commitSpeed(
                speed +
                  (nativeEvent.actionName === 'increment'
                    ? playbackSpeedStep
                    : -playbackSpeedStep),
              )
            }
            onLayout={({ nativeEvent }) => {
              trackHeight.current = nativeEvent.layout.height;
            }}
            style={styles.sliderHitTarget}
            testID="playbackSpeed.slider"
          >
            <View style={styles.track} pointerEvents="none">
              <View style={styles.fill(percent)} />
              {speedTicks.map(tick => (
                <View key={tick} style={styles.tick(tick <= speed)} />
              ))}
            </View>
            <View style={styles.thumb(percent)} pointerEvents="none" />
          </View>
          <Text variant="caption" tone="secondary">
            {formatPlaybackSpeed(playbackSpeedMin)}
          </Text>
        </View>

        <View style={styles.controlsColumn}>
          <Text variant="display" align="center" testID="playbackSpeed.value">
            {`${speed.toFixed(2)}×`}
          </Text>
          <View style={styles.stepperRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate('sampleAudio.speed.decrease')}
              accessibilityState={{ disabled: atMin }}
              disabled={atMin}
              onPress={() => commitSpeed(speed - playbackSpeedStep)}
              style={({ pressed }) => [
                styles.stepButton(atMin),
                !atMin && pressed && styles.stepPressed,
              ]}
              testID="playbackSpeed.decrease"
            >
              <Text variant="cardTitle" tone={atMin ? 'disabled' : 'primary'}>
                −
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={translate('sampleAudio.speed.increase')}
              accessibilityState={{ disabled: atMax }}
              disabled={atMax}
              onPress={() => commitSpeed(speed + playbackSpeedStep)}
              style={({ pressed }) => [
                styles.stepButton(atMax),
                !atMax && pressed && styles.stepPressed,
              ]}
              testID="playbackSpeed.increase"
            >
              <Text variant="cardTitle" tone={atMax ? 'disabled' : 'primary'}>
                +
              </Text>
            </Pressable>
          </View>
          <View style={styles.presetsColumn}>
            {playbackSpeedPresets.map(preset => {
              const selected = speed === preset;
              return (
                <Pressable
                  key={preset}
                  accessibilityRole="button"
                  accessibilityLabel={formatPlaybackSpeed(preset)}
                  accessibilityState={{ selected }}
                  onPress={() => commitSpeed(preset)}
                  style={({ pressed }) => [
                    styles.presetButton(selected),
                    !selected && pressed && styles.stepPressed,
                  ]}
                  testID={`playbackSpeed.preset.${preset}`}
                >
                  <Text
                    variant="label"
                    tone={selected ? 'onSelected' : 'secondary'}
                  >
                    {formatPlaybackSpeed(preset)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
