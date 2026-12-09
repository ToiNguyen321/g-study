import type { EffectCallback } from 'react';
import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import { useDailyEnglish } from '../use-daily-english';
import { render, unmount } from '../../../../../test-utils/render';

const mockRead = jest.fn(async () => null);
const mockLevel = jest.fn<Promise<{ level: string } | null>, []>();
const mockSubscribe = jest.fn((_listener: () => void) => () => {});
const mockService = { read: mockRead, subscribe: mockSubscribe };
const mockLearning = {
  scope: { ownerId: 'retired-owner', languageProfileId: 'retired-language' },
  placement: { level: mockLevel },
};
// Lifecycle unit: navigation focus and scope/service inputs are boundaries; the production hook owns cancellation and timers.
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    useFocusEffect: (effect: EffectCallback) => useEffect(effect, [effect]),
  };
});
jest.mock('@/di/local-app', () => ({
  localApp: { dailyEnglish: () => mockService },
}));
jest.mock('@/presentation/features/learning/use-learning', () => ({
  useLearning: () => mockLearning,
}));
function DailyProjection() {
  useDailyEnglish();
  return null;
}
beforeEach(() => {
  mockRead.mockClear();
  mockLevel.mockReset().mockResolvedValue(null);
  mockSubscribe.mockClear();
});
afterEach(() => jest.restoreAllMocks());

test('queued AppState/service events cannot schedule a midnight timer or read retired learner data after unmount', async () => {
  const subscriptions = jest.spyOn(AppState, 'addEventListener');
  const root = await render(<DailyProjection />);
  expect(mockRead).toHaveBeenCalledTimes(1);
  const event = subscriptions.mock.calls.find(
    ([name]) => name === 'change',
  )?.[1];
  const changed = mockSubscribe.mock.calls[0][0];
  await unmount(root);
  const schedule = jest.spyOn(global, 'setTimeout');
  event?.('active');
  changed();
  expect(schedule).not.toHaveBeenCalled();
  expect(mockRead).toHaveBeenCalledTimes(1);
});

test('a delayed level result cannot write a daily snapshot for the old owner after unmount', async () => {
  let finish: (value: { level: string } | null) => void = () => {};
  mockLevel.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  const root = await render(<DailyProjection />);
  await unmount(root);
  await act(async () => finish({ level: 'A1' }));
  expect(mockRead).not.toHaveBeenCalled();
});
