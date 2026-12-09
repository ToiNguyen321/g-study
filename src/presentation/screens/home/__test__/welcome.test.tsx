import { AppState } from 'react-native';
import { act } from 'react-test-renderer';
import App from '../../../../../App';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findByRole,
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';
const mockConnection = openTestDatabase();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockConnection.database,
}));
afterAll(() => mockConnection.close());
afterEach(() => jest.useRealTimers());

test('Home shows its date and changes local greeting through day periods and when returning from another tab', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  jest.setSystemTime(new Date(2026, 11, 9, 11, 59));
  AppState.currentState = 'active';
  const root = await render(<App />);
  await skipOnboarding(root);
  const greeting = () => findNative(root, 'home.greeting')[0].props.children;
  expect(greeting()).toBe(`${translate('home.welcome.morning')} 👋`);
  expect(findNative(root, 'home.slogan')).toHaveLength(0);
  expect(findNative(root, 'home.date')[0].props.children).toBe(
    new Intl.DateTimeFormat('vi-VN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date(2026, 11, 9)),
  );
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60000);
  });
  expect(greeting()).toBe(`${translate('home.welcome.afternoon')} 👋`);
  for (const [hour, key] of [
    [18, 'home.welcome.evening'],
    [22, 'home.welcome.night'],
    [5, 'home.welcome.morning'],
  ] as const) {
    await press(
      findByRole(root, 'tab').find(
        n => n.props.accessibilityLabel === translate('library.title'),
      )!,
    );
    jest.setSystemTime(new Date(2026, 11, 10, hour));
    await press(
      findByRole(root, 'tab').find(
        n => n.props.accessibilityLabel === translate('home.title'),
      )!,
    );
    expect(greeting()).toBe(`${translate(key)} 👋`);
    expect(findNative(root, 'home.date')).toHaveLength(1);
  }
});
