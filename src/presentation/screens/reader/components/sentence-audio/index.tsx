import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { SampleAudioSource } from '@/domain/entities/audio/sample-audio';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { useSampleAudioPlayer } from '@/presentation/components/sample-audio-player/hook';
import { offlineTtsErrorKey } from '@/presentation/utils/offline-tts-error';

/** Headless Reader playback, mounted only after a speaker tap. Uses the installed voice/cache;
 * generates missing audio once, stops on unmount/selection/background, and never downloads models.
 */
export function ReaderSentenceAudio({
  source,
  onPlaybackChange,
  onStateChange,
  onFinish,
  onSetupOffline,
}: {
  source: SampleAudioSource;
  onPlaybackChange: (playing: boolean) => void;
  onStateChange: (state: { loading: boolean; playing: boolean }) => void;
  onFinish: () => void;
  onSetupOffline: () => void;
}) {
  const { asset, state, error, generating } = useSampleAudioPlayer(
    source,
    false,
    'kitten',
    true,
    true,
  );
  const { showPopup, showToast } = useOverlays();
  const focused = useIsFocused();
  const played = useRef(false);
  const callbacks = useRef({ onFinish, onSetupOffline });
  callbacks.current = { onFinish, onSetupOffline };
  useEffect(() => {
    if (!focused) callbacks.current.onFinish();
    const subscription = AppState.addEventListener('change', phase => {
      if (phase !== 'active') callbacks.current.onFinish();
    });
    return () => subscription.remove();
  }, [focused]);
  const playing = state?.playing === true;
  const loading = !error && (asset === undefined || generating);
  useEffect(() => {
    onStateChange({ loading, playing });
  }, [loading, playing, onStateChange]);
  useEffect(
    () => () => {
      onStateChange({ loading: false, playing: false });
      onPlaybackChange(false);
    },
    [onStateChange, onPlaybackChange],
  );
  useEffect(() => {
    onPlaybackChange(playing);
    if (playing) played.current = true;
    else if (played.current) callbacks.current.onFinish();
  }, [playing, state?.positionMs, onPlaybackChange]);
  useEffect(() => {
    if (!error) return;
    if (error.code === 'cancelled') {
      callbacks.current.onFinish();
      return;
    }
    if (error.code === 'offlineModelMissing') {
      showPopup(
        ({ dismiss }) => (
          <Block gap="md">
            <Text t18n="offlineTts.error.modelMissing" />
            <Button
              t18n="reader.audio.provider.setup"
              onPress={() => {
                dismiss();
                callbacks.current.onSetupOffline();
              }}
              testID="reader.audio.provider.setup"
            />
          </Block>
        ),
        { titleKey: 'sampleAudio.title' },
      );
    } else showToast(offlineTtsErrorKey(error), { tone: 'error' });
    callbacks.current.onFinish();
  }, [error, showPopup, showToast]);
  return null;
}
