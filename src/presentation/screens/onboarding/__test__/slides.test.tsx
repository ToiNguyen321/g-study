import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  PanResponder,
} from 'react-native';
import type {
  PanResponderCallbacks,
  PanResponderGestureState,
  GestureResponderEvent,
} from 'react-native';
import { act } from 'react-test-renderer';
import { translate } from '@/locales/i18n';
import { OnboardingScreen } from '..';
import { findNative, press, render } from '../../../../../test-utils/render';

const mockFinish = jest.fn(async (_sample: boolean) => {});
jest.mock('../components/resource-preparation', () => ({
  ResourcePreparation: () => {
    const { View } = jest.requireActual('react-native');
    return <View testID="preparation.fixture" />;
  },
}));
jest.mock('../hook', () => ({
  useOnboardingViewModel: () => ({
    busy: false,
    error: false,
    finish: mockFinish,
  }),
}));

beforeEach(() => mockFinish.mockClear());
afterEach(() => jest.restoreAllMocks());

async function tap(root: Awaited<ReturnType<typeof render>>, id: string) {
  await press(findNative(root, id)[0]);
}

test('four slides highlight inline notes before practice; only the last slide can open the sample', async () => {
  const root = await render(<OnboardingScreen />);
  expect(findNative(root, 'onboarding.slide.title')[0].props.children).toBe(
    translate('onboarding.slide.read.title'),
  );
  expect(findNative(root, 'onboarding.back')).toHaveLength(0);
  expect(findNative(root, 'onboarding.try')).toHaveLength(0);
  await tap(root, 'onboarding.next');
  expect(findNative(root, 'onboarding.preview.1')).toHaveLength(1);
  expect(findNative(root, 'onboarding.preview.notes.paragraph')).toHaveLength(
    1,
  );
  expect(findNative(root, 'onboarding.slide.title')[0].props.children).toBe(
    translate('onboarding.slide.notes.title'),
  );
  expect(findNative(root, 'onboarding.try')).toHaveLength(0);
  expect(
    findNative(root, 'onboarding.pagination')[0].props.accessibilityValue,
  ).toMatchObject({ now: 2, max: 4 });
  await tap(root, 'onboarding.next');
  expect(findNative(root, 'onboarding.slide.title')[0].props.children).toBe(
    translate('onboarding.slide.practice.title'),
  );
  await tap(root, 'onboarding.next');
  expect(findNative(root, 'onboarding.slide.title')[0].props.children).toBe(
    translate('onboarding.slide.review.title'),
  );
  expect(findNative(root, 'onboarding.next')).toHaveLength(0);
  await tap(root, 'onboarding.back');
  expect(findNative(root, 'onboarding.preview.2')).toHaveLength(1);
  expect(mockFinish).not.toHaveBeenCalled();
  await tap(root, 'onboarding.next');
  await tap(root, 'onboarding.try');
  expect(findNative(root, 'preparation.fixture')).toHaveLength(1);
  expect(mockFinish).not.toHaveBeenCalled();
});

test.each([0, 1, 2, 3])(
  'skip is available on page %s without creating a sample',
  async page => {
    const root = await render(<OnboardingScreen />);
    for (let i = 0; i < page; i++) await tap(root, 'onboarding.next');
    expect(
      root.findAll(
        node =>
          typeof node.type === 'string' &&
          node.props.children === translate('onboarding.preview.example'),
      ),
    ).toHaveLength(0);
    await tap(root, 'onboarding.skip');
    expect(mockFinish).toHaveBeenCalledWith(false);
  },
);

test('action slots reserve space while hidden controls cannot be tapped or read', async () => {
  const root = await render(<OnboardingScreen />);
  const slots = () => findNative(root, 'onboarding.actions')[0].children;
  expect(slots()).toHaveLength(2);
  expect(findNative(root, 'onboarding.home')).toHaveLength(0);
  expect(
    root.findAll(
      node =>
        typeof node.type === 'string' &&
        node.props.importantForAccessibility === 'no-hide-descendants' &&
        node.props.pointerEvents === 'none',
    ),
  ).toHaveLength(2);
  await tap(root, 'onboarding.next');
  expect(slots()).toHaveLength(2);
  expect(findNative(root, 'onboarding.back')).toHaveLength(1);
  expect(findNative(root, 'onboarding.home')).toHaveLength(0);
  await tap(root, 'onboarding.next');
  expect(slots()).toHaveLength(2);
  expect(findNative(root, 'onboarding.try')).toHaveLength(0);
  await tap(root, 'onboarding.next');
  expect(findNative(root, 'onboarding.try')).toHaveLength(1);
  expect(mockFinish).not.toHaveBeenCalled();
});

test('last page home and Android Back leave onboarding only at the first page', async () => {
  let back: (() => boolean | null | undefined) | undefined;
  const remove = jest.fn();
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, listener) => {
      back = () => listener({ type: 'hardwareBackPress', timeStamp: 0 });
      return { remove };
    });
  const root = await render(<OnboardingScreen />);
  await tap(root, 'onboarding.next');
  await act(async () => {
    back?.();
  });
  expect(findNative(root, 'onboarding.preview.0')).toHaveLength(1);
  expect(mockFinish).not.toHaveBeenCalled();
  await act(async () => {
    back?.();
  });
  expect(mockFinish).toHaveBeenCalledWith(false);
  mockFinish.mockClear();
  await tap(root, 'onboarding.next');
  await tap(root, 'onboarding.next');
  await tap(root, 'onboarding.next');
  expect(findNative(root, 'onboarding.try')).toHaveLength(1);
  await tap(root, 'onboarding.skip');
  expect(mockFinish).toHaveBeenCalledWith(false);
});

test('horizontal swipes change slides; vertical gestures keep scrolling; reduced motion skips animation', async () => {
  jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  const timing = jest.spyOn(Animated, 'timing');
  let gestures!: PanResponderCallbacks;
  const create = PanResponder.create;
  jest.spyOn(PanResponder, 'create').mockImplementation(callbacks => {
    gestures = callbacks;
    return create(callbacks);
  });
  const root = await render(<OnboardingScreen />);
  const event = {} as GestureResponderEvent;
  const vertical = { dx: 10, dy: 100 } as PanResponderGestureState;
  expect(gestures.onMoveShouldSetPanResponder?.(event, vertical)).toBe(false);
  const swipe = { dx: -100, dy: 10 } as PanResponderGestureState;
  expect(gestures.onMoveShouldSetPanResponder?.(event, swipe)).toBe(true);
  await act(async () => {
    gestures.onPanResponderRelease?.(event, swipe);
  });
  expect(findNative(root, 'onboarding.preview.1')).toHaveLength(1);
  await act(async () => {
    gestures.onPanResponderRelease?.(event, { ...swipe, dx: 100 });
  });
  expect(findNative(root, 'onboarding.preview.0')).toHaveLength(1);
  expect(timing).not.toHaveBeenCalled();
  expect(mockFinish).not.toHaveBeenCalled();
});
