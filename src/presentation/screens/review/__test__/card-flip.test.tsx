import { Animated, Pressable, Text } from 'react-native';
import { act } from 'react-test-renderer';

import { findNative, press, render } from '../../../../../test-utils/render';
import { useCardFlip } from '../components/card-flip';

function Card({ animate = true }: { animate?: boolean }) {
  const flip = useCardFlip();
  return (
    <>
      <Text testID="face">{flip.showingFront ? 'front' : 'back'}</Text>
      {flip.turning && <Text testID="turning">Turning</Text>}
      <Pressable testID="flip" onPress={() => flip.flip(animate)} />
      <Pressable testID="cancel" onPress={flip.cancel} />
      <Pressable testID="reset" onPress={flip.reset} />
    </>
  );
}

test('rotates once per flip and ignores an old completion after cancellation and reset', async () => {
  jest.useFakeTimers();
  const completions: ((result: { finished: boolean }) => void)[] = [];
  const timing = jest.spyOn(Animated, 'timing').mockImplementation(() => ({
    start: callback => {
      if (callback) completions.push(callback);
    },
    stop: jest.fn(),
    reset: jest.fn(),
  }));
  try {
    const root = await render(<Card />);
    const tap = (id: string) => press(findNative(root, id)[0]);
    const face = () => findNative(root, 'face')[0].props.children;

    await tap('flip');
    await tap('flip');
    expect(timing).toHaveBeenCalledTimes(1);
    expect(timing).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ toValue: 180, useNativeDriver: true }),
    );
    expect(face()).toBe('front');
    await act(() => jest.advanceTimersByTime(150));
    expect(face()).toBe('back');
    await act(() => completions[0]({ finished: true }));
    expect(findNative(root, 'turning')).toHaveLength(0);

    await tap('flip');
    await tap('cancel');
    await act(() => jest.advanceTimersByTime(300));
    expect(face()).toBe('back');
    await tap('reset');
    await act(() => completions[1]({ finished: true }));
    expect(face()).toBe('front');
    expect(findNative(root, 'turning')).toHaveLength(0);
  } finally {
    timing.mockRestore();
    jest.useRealTimers();
  }
});

test('shows the answer immediately when motion is reduced', async () => {
  const root = await render(<Card animate={false} />);
  await press(findNative(root, 'flip')[0]);
  expect(findNative(root, 'face')[0].props.children).toBe('back');
  expect(findNative(root, 'turning')).toHaveLength(0);
});
