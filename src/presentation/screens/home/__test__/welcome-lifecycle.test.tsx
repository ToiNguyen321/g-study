import { AppState } from 'react-native';
import { useWelcome } from '../components/welcome/hook';
import { render, unmount } from '../../../../../test-utils/render';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
function WelcomeClock() {
  useWelcome();
  return null;
}

test('a queued foreground event cannot restart the Home clock after its learner tree was retired', async () => {
  jest.useFakeTimers();
  const before = AppState.currentState;
  AppState.currentState = 'active';
  const subscriptions = jest.spyOn(AppState, 'addEventListener');
  try {
    const root = await render(<WelcomeClock />);

    const event = subscriptions.mock.calls.find(
      ([name]) => name === 'change',
    )?.[1];
    expect(event).toBeDefined();
    await unmount(root);
    // React's act harness has its own timers. Observe only scheduling caused by
    // the retired native callback, rather than asserting a global timer count.
    const schedule = jest.spyOn(global, 'setTimeout');
    try {
      event?.('active');
      expect(schedule).not.toHaveBeenCalled();
    } finally {
      schedule.mockRestore();
    }
  } finally {
    subscriptions.mockRestore();
    AppState.currentState = before;
    jest.useRealTimers();
  }
});
