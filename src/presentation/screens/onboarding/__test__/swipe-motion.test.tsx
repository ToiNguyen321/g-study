import { AccessibilityInfo, Animated, PanResponder } from 'react-native';
import type {
  GestureResponderEvent,
  PanResponderCallbacks,
  PanResponderGestureState,
} from 'react-native';
import { act } from 'react-test-renderer';
import { useOnboardingSlides } from '../use-slides';
import { render } from '../../../../../test-utils/render';

afterEach(() => jest.restoreAllMocks());

test('drag follows the finger, short swipes snap back and page entry uses the swipe direction', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(false);
  const timing = jest.spyOn(Animated, 'timing');
  let gestures!: PanResponderCallbacks;
  const create = PanResponder.create;
  jest.spyOn(PanResponder, 'create').mockImplementation(callbacks => {
    gestures = callbacks;
    return create(callbacks);
  });
  let model!: ReturnType<typeof useOnboardingSlides>;
  const skip = jest.fn();
  function Harness() {
    model = useOnboardingSlides(false, skip);
    return null;
  }
  await render(<Harness />);
  const offsets = jest.spyOn(model.translateX, 'setValue');
  const event = {} as GestureResponderEvent;
  const drag = { dx: -32, dy: 0 } as PanResponderGestureState;
  await act(async () => {
    gestures.onPanResponderGrant?.(event, drag);
    gestures.onPanResponderMove?.(event, drag);
  });
  expect(offsets).toHaveBeenCalledWith(-32);
  await act(async () => {
    gestures.onPanResponderRelease?.(event, drag);
  });
  expect(model.page).toBe(0);
  expect(timing).toHaveBeenCalledWith(
    model.translateX,
    expect.objectContaining({ toValue: 0, duration: 280 }),
  );

  offsets.mockClear();
  await act(async () => {
    gestures.onPanResponderRelease?.(event, { ...drag, dx: -100 });
  });
  expect(model.page).toBe(1);
  expect(offsets.mock.calls.some(([offset]) => offset > 0)).toBe(true);
  offsets.mockClear();
  await act(async () => {
    gestures.onPanResponderRelease?.(event, { ...drag, dx: 100 });
  });
  expect(model.page).toBe(0);
  expect(offsets.mock.calls.some(([offset]) => offset < 0)).toBe(true);
  expect(skip).not.toHaveBeenCalled();
});
