import { act } from 'react-test-renderer';

import {
  clampPlaybackSpeed,
  normalizePlaybackSpeed,
} from '@/domain/entities/audio/sample-audio';
import { createNativeAudioPlayer } from '@/infrastructure/media/native-sample-audio';
import { PlaybackSpeedPicker } from '@/presentation/components/playback-speed-picker';
import type { Spec } from '@/specs/NativeGStudyMedia';

import { findNative, press, render } from '../../../../../test-utils/render';

describe('PlaybackSpeedPicker and speed validation', () => {
  it('validates and snaps speeds inside [0.75, 1.5] with 0.05 step and float32 tolerance', async () => {
    expect(normalizePlaybackSpeed(0.7)).toBeNull();
    expect(normalizePlaybackSpeed(1.55)).toBeNull();
    expect(normalizePlaybackSpeed(0.97)).toBeNull();
    // IEEE-754 float32 round-trip from native players (e.g. AVAudioPlayer / MediaPlayer)
    expect(normalizePlaybackSpeed(0.75)).toBe(0.75);
    expect(normalizePlaybackSpeed(0.8500000238418579)).toBe(0.85);
    expect(normalizePlaybackSpeed(1.149999976158142)).toBe(1.15);
    expect(normalizePlaybackSpeed(1.5)).toBe(1.5);
    expect(clampPlaybackSpeed(0.5)).toBe(0.75);
    expect(clampPlaybackSpeed(2)).toBe(1.5);

    const mockNative = {
      load: async () =>
        JSON.stringify({
          durationMs: 1200,
          positionMs: 0,
          playing: false,
          speed: 0.949999988079071,
          looping: false,
        }),
    } as unknown as Spec;
    const player = createNativeAudioPlayer(mockNative);
    const loaded = await player.load('s1', 'file-1');
    expect(loaded).toEqual({
      kind: 'right',
      value: {
        durationMs: 1200,
        positionMs: 0,
        playing: false,
        speed: 0.95,
        looping: false,
      },
    });
  });

  it('supports vertical adjustable steps, +/- steppers, and presets without exceeding bounds', async () => {
    const onChange = jest.fn();
    const root = await render(
      <PlaybackSpeedPicker initialSpeed={1} onChange={onChange} />,
    );

    const slider = findNative(root, 'playbackSpeed.slider')[0];
    await act(async () =>
      slider.props.onLayout({ nativeEvent: { layout: { height: 200 } } }),
    );
    await act(async () =>
      slider.props.onAccessibilityAction({
        nativeEvent: { actionName: 'increment' },
      }),
    );
    expect(onChange).toHaveBeenLastCalledWith(1.05);

    await press(findNative(root, 'playbackSpeed.preset.0.75')[0]);
    expect(onChange).toHaveBeenLastCalledWith(0.75);
    expect(
      findNative(root, 'playbackSpeed.decrease')[0].props.accessibilityState
        .disabled,
    ).toBe(true);

    await press(findNative(root, 'playbackSpeed.increase')[0]);
    expect(onChange).toHaveBeenLastCalledWith(0.8);

    await press(findNative(root, 'playbackSpeed.preset.1.5')[0]);
    expect(onChange).toHaveBeenLastCalledWith(1.5);
    expect(
      findNative(root, 'playbackSpeed.increase')[0].props.accessibilityState
        .disabled,
    ).toBe(true);
  });
});
