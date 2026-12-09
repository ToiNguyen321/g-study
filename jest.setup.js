/* eslint-env jest */

jest.mock('react-native-safe-area-context', () => {
  return jest.requireActual('react-native-safe-area-context/jest/mock').default;
});

jest.mock('react-native-gesture-handler', () => ({
  GestureHandlerRootView: jest.requireActual('react-native').View,
  // The native wrapper exposes FlatList; keep its real list behavior in Reader flows.
  FlatList: jest.requireActual('react-native').FlatList,
}));

jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const { View } = jest.requireActual('react-native');
  const mock = jest.requireActual('@gorhom/bottom-sheet/mock');

  class BottomSheet extends mock.default {
    render() {
      const { handleComponent: Handle, handleIndicatorStyle } = this.props;
      return React.createElement(
        React.Fragment,
        null,
        Handle &&
          React.createElement(Handle, { indicatorStyle: handleIndicatorStyle }),
        super.render(),
      );
    }
  }

  return {
    ...mock,
    default: BottomSheet,
    BottomSheetHandle: View,
    __esModule: true,
  };
});

jest.mock('react-native-svg', () => {
  const React = require('react');
  const { View } = jest.requireActual('react-native');
  const mockElement = (name: string) => {
    const Component = (props: Record<string, unknown>) =>
      React.createElement(View, { ...props, accessibilityHint: name });
    Component.displayName = name;
    return Component;
  };
  const Svg = mockElement('Svg');
  return {
    __esModule: true,
    default: Svg,
    Svg,
    Path: mockElement('Path'),
    Rect: mockElement('Rect'),
    Circle: mockElement('Circle'),
    Defs: mockElement('Defs'),
    Mask: mockElement('Mask'),
    G: mockElement('G'),
    ClipPath: mockElement('ClipPath'),
    Line: mockElement('Line'),
    Polygon: mockElement('Polygon'),
    Polyline: mockElement('Polyline'),
  };
});

jest.mock('react-native-unistyles', () =>
  require('./test-utils/unistyles-mock'),
);

require('./src/styles/unistyles');

beforeEach(() => {
  // Native foreground is the boundary fixture for mounted app flows. Tests of
  // background/interruption explicitly change this state and dispatch events.
  jest.requireActual('react-native').AppState.currentState = 'active';
  const { setTestSystemTheme, UnistylesRuntime } = jest.requireMock(
    'react-native-unistyles',
  );
  setTestSystemTheme('light');
  UnistylesRuntime.setAdaptiveThemes(true);
});
