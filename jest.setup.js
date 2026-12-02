/* eslint-env jest */

jest.mock('react-native-safe-area-context', () => {
  return jest.requireActual('react-native-safe-area-context/jest/mock').default;
});

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: jest.requireActual('react-native').View,
}));

jest.mock('@gorhom/bottom-sheet', () => ({
  ...jest.requireActual('@gorhom/bottom-sheet/mock'),
  __esModule: true,
}));

jest.mock('react-native-unistyles', () =>
  require('./test-utils/unistyles-mock'),
);

require('./src/styles/unistyles');

beforeEach(() => {
  const { setTestSystemTheme, UnistylesRuntime } = jest.requireMock(
    'react-native-unistyles',
  );
  setTestSystemTheme('light');
  UnistylesRuntime.setAdaptiveThemes(true);
});
