import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';

import { Pressable, View } from 'react-native';

import type {
  SampleAudioProvider,
  SampleAudioSource,
} from '@/domain/entities/audio/sample-audio';
import { formatPlaybackSpeed } from '@/domain/entities/audio/sample-audio';
import { translate } from '@/locales/i18n';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Card } from '@/presentation/components/card';
import { Icon } from '@/presentation/components/icon';
import { IconButton } from '@/presentation/components/icon-button';
import { Loading } from '@/presentation/components/loading';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { PlaybackSpeedPicker } from '@/presentation/components/playback-speed-picker';
import { Text } from '@/presentation/components/text';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

import { useSampleAudioPlayer } from './hook';
import { styles } from './styles';

function clock(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Compact, iOS-inspired sentence audio player with interactive timeline scrubber,
 * centered circular play/pause control, loop toggle, and YouTube-style speed picker.
 */
export function SampleAudioPlayer({
  source,
  cacheOnly = false,
  onActivityChange,
  onPlaybackChange,
  onClose,
  onSetupOffline,
  autoPlay = false,
}: {
  source: SampleAudioSource;
  cacheOnly?: boolean;
  onActivityChange?: (active: boolean) => void;
  onPlaybackChange?: (playing: boolean) => void;
  onClose?: () => void;
  provider?: SampleAudioProvider;
  onSetupOffline?: () => void;
  autoPlay?: boolean;
}) {
  const provider = 'kitten';
  const navigation = useNavigation();
  const {
    asset,
    offlineConfig,
    state,
    generating,
    error,
    generate,
    control,
    seekBy,
    reload,
  } = useSampleAudioPlayer(source, cacheOnly, provider, autoPlay);
  const { showPopup } = useOverlays();
  const [trackWidth, setTrackWidth] = useState(0);
  useEffect(() => {
    onActivityChange?.(generating || state?.playing === true);
    return () => onActivityChange?.(false);
  }, [generating, state?.playing, onActivityChange]);
  // A fresh native position sample can re-establish foreground playback after returning to the app.
  useEffect(() => {
    onPlaybackChange?.(state?.playing === true);
  }, [state?.playing, state?.positionMs, onPlaybackChange]);
  useEffect(() => () => onPlaybackChange?.(false), [onPlaybackChange]);
  const position = state?.positionMs ?? 0;
  const duration = state?.durationMs ?? asset?.durationMs;
  const progress = duration
    ? Math.min(100, Math.round((position / duration) * 100))
    : 0;
  const speed = state?.speed ?? 1;
  const looping = state?.looping === true;
  const setupOffline =
    provider === 'kitten' && error?.code === 'offlineModelMissing'
      ? onSetupOffline ?? (() => navigation.navigate('OfflineVoice'))
      : undefined;

  function openSpeedPicker() {
    showPopup(
      () => (
        <PlaybackSpeedPicker
          initialSpeed={speed}
          onChange={next => control('speed', next)}
        />
      ),
      { titleKey: 'sampleAudio.speed', scroll: false },
    );
  }

  return (
    <Card testID="sampleAudio.root">
      <Block gap="sm">
        <View style={onClose ? styles.header : undefined}>
          <Text variant="caption" tone="secondary">
            {offlineConfig
              ? `${translate('reader.audio.provider.kitten')} · ${
                  offlineConfig.voice
                }`
              : translate('reader.audio.provider.kitten')}
          </Text>
          {onClose && (
            <IconButton
              icon="close"
              labelKey="sampleAudio.hide"
              onPress={onClose}
              testID="sampleAudio.close"
            />
          )}
        </View>
        {asset === undefined && !error && <Loading />}
        {setupOffline ? (
          <Button
            t18n="reader.audio.provider.setup"
            variant="outline"
            onPress={setupOffline}
            testID="reader.audio.provider.setup"
          />
        ) : (
          asset === undefined &&
          error && (
            <Button t18n="common.retry" variant="outline" onPress={reload} />
          )
        )}
        {asset === null && (
          <>
            <Text t18n="sampleAudio.missing" />
            {!cacheOnly && !setupOffline && (
              <>
                <Text
                  t18n={'offlineTts.localDisclosure'}
                  variant="caption"
                  tone="secondary"
                />
                <Button
                  t18n="sampleAudio.generate"
                  onPress={generate}
                  loading={generating}
                  disabled={generating}
                  testID="sampleAudio.generate"
                />
              </>
            )}
          </>
        )}
        {asset && (
          <View style={styles.playerSurface}>
            <Pressable
              accessibilityRole="adjustable"
              accessibilityLabel={translate('sampleAudio.timeline')}
              accessibilityState={{ disabled: !duration }}
              accessibilityValue={{
                min: 0,
                max: duration ?? 0,
                now: position,
              }}
              accessibilityActions={[
                { name: 'increment' },
                { name: 'decrement' },
              ]}
              disabled={!duration}
              onAccessibilityAction={({ nativeEvent }) => {
                if (!duration) return;
                if (nativeEvent.actionName === 'increment') seekBy(5000);
                if (nativeEvent.actionName === 'decrement') seekBy(-5000);
              }}
              onLayout={({ nativeEvent }) =>
                setTrackWidth(nativeEvent.layout.width)
              }
              onPress={({ nativeEvent }) => {
                if (!duration || trackWidth <= 0) return;
                const ratio = Math.min(
                  1,
                  Math.max(0, nativeEvent.locationX / trackWidth),
                );
                control('seek', Math.round(ratio * duration));
              }}
              style={styles.scrubberHitTarget}
              testID="sampleAudio.timeline"
            >
              <View style={styles.scrubberTrackWrap} pointerEvents="none">
                <View style={styles.scrubberTrack}>
                  <View style={styles.elapsed(progress)} />
                </View>
                <View style={styles.scrubberThumb(progress)} />
              </View>
            </Pressable>
            <View style={styles.timeRow}>
              <Text
                variant="caption"
                tone="secondary"
                testID="sampleAudio.elapsed"
              >
                {clock(position)}
              </Text>
              <Text
                variant="caption"
                tone="secondary"
                testID="sampleAudio.duration"
              >
                {clock(duration ?? 0)}
              </Text>
            </View>
            <View style={styles.controlsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate('sampleAudio.loop')}
                accessibilityState={{ disabled: !state, selected: looping }}
                disabled={!state}
                onPress={() => control('loop', looping ? 0 : 1)}
                style={({ pressed }) => [
                  styles.secondaryControl(looping, !state),
                  state && !looping && pressed && styles.secondaryPressed,
                ]}
                testID="sampleAudio.loop"
              >
                <Icon
                  name="repeat"
                  size="sm"
                  tone={!state ? 'muted' : looping ? 'onSelected' : 'secondary'}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={translate(
                  state?.playing ? 'sampleAudio.pause' : 'sampleAudio.play',
                )}
                accessibilityState={{ disabled: generating }}
                disabled={generating}
                onPress={() => control(state?.playing ? 'pause' : 'play')}
                style={({ pressed }) => [
                  styles.playButton(generating),
                  pressed && styles.playButtonPressed,
                ]}
                testID="sampleAudio.playPause"
              >
                <Icon
                  name={state?.playing ? 'pause' : 'play'}
                  size="md"
                  tone={generating ? 'muted' : 'onPrimary'}
                />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${translate(
                  'sampleAudio.speed',
                )} ${formatPlaybackSpeed(speed)}`}
                accessibilityState={{
                  disabled: generating,
                  selected: speed !== 1,
                }}
                disabled={generating}
                onPress={openSpeedPicker}
                style={({ pressed }) => [
                  styles.secondaryControl(speed !== 1, generating),
                  !generating &&
                    speed === 1 &&
                    pressed &&
                    styles.secondaryPressed,
                ]}
                testID="sampleAudio.speed"
              >
                <Text
                  variant="label"
                  tone={
                    generating
                      ? 'disabled'
                      : speed !== 1
                      ? 'onSelected'
                      : 'secondary'
                  }
                >
                  {formatPlaybackSpeed(speed)}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
        {error && (
          <Text tone="error" accessibilityRole="alert">
            {translate(offlineTtsErrorKey(error))}
          </Text>
        )}
      </Block>
    </Card>
  );
}
