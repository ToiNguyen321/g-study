import { Alert, AppState, TextInput } from 'react-native';
import { act } from 'react-test-renderer';
import { createStaticNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { OfflineTranslationScreen } from '../index';
import { findNative, press, render } from '../../../../../test-utils/render';
import { translate } from '@/locales/i18n';

let mockReady = false;
const mockDownload = jest.fn<Promise<void>, [boolean]>();
const mockRemove = jest.fn(async () => {
  mockReady = false;
});
const mockTranslate = jest.fn();
const Stack = createNativeStackNavigator({
  screens: { OfflineTranslation: OfflineTranslationScreen },
});
const Navigation = createStaticNavigation(Stack);
// This screen-only harness injects workspace identity at the context boundary.
jest.mock('@/app/local-workspace-provider', () => ({
  ...jest.requireActual<typeof import('@/app/local-workspace-provider')>(
    '@/app/local-workspace-provider',
  ),
  useLocalWorkspace: () => ({
    profile: { id: 'qa-owner' },
    languageProfile: { id: 'qa-language' },
  }),
}));
jest.mock('@/specs/NativeGStudyTranslation', () => ({
  status: async () =>
    JSON.stringify({
      supported: true,
      ready: mockReady,
      model: 'fixture-sdk:vi:revision-unknown',
    }),
  download: (cellular: boolean) => mockDownload(cellular),
  remove: () => mockRemove(),
  translate: (text: string, source: string, target: string) =>
    mockTranslate(text, source, target),
  close: async () => {},
}));

test('model screen does not preload and follows explicit Wi-Fi confirmation and SDK completion', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let finish!: () => void;
  mockDownload.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = () => {
          mockReady = true;
          resolve();
        };
      }),
  );
  try {
    const root = await render(<Navigation />);
    expect(mockDownload).not.toHaveBeenCalled();
    expect(mockTranslate).not.toHaveBeenCalled();
    await press(findNative(root, 'offlineTranslation.download')[0]);
    expect(alert).toHaveBeenLastCalledWith(
      translate('offlineTranslation.download'),
      translate('offlineTranslation.confirmWifi'),
      expect.any(Array),
    );
    await act(async () => {
      alert.mock.calls[0][2]?.[1]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenCalledWith(false);
    expect(findNative(root, 'offlineTranslation.download')).toHaveLength(0);
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(0);
    await act(async () => {
      finish();
    });
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(1);
    await press(findNative(root, 'offlineTranslation.remove')[0]);
    await act(async () => {
      alert.mock.calls[1][2]?.[1]?.onPress?.();
    });
    expect(mockRemove).toHaveBeenCalledTimes(1);
    expect(findNative(root, 'offlineTranslation.download')).toHaveLength(1);
  } finally {
    alert.mockRestore();
  }
});

// Foreground is an explicit native boundary condition; RN Jest supplies an unknown state.
let previousAppState: typeof AppState.currentState;
beforeEach(() => {
  previousAppState = AppState.currentState;
  AppState.currentState = 'active';
});
afterEach(() => {
  AppState.currentState = previousAppState;
});

test('phrase tool translates explicitly in each direction and removes a stale preview on edit', async () => {
  mockReady = true;
  mockTranslate.mockResolvedValue('Cảm ơn bạn.');
  const before = mockTranslate.mock.calls.length;
  const root = await render(<Navigation />);
  const input = () =>
    root
      .findAllByType(TextInput)
      .find(
        node => node.props.testID === 'offlineTranslation.workbench.input',
      )!;
  await act(async () => input().props.onChangeText('Thank you.'));
  expect(mockTranslate).toHaveBeenCalledTimes(before);
  await press(
    findNative(root, 'offlineTranslation.workbench.result.translate')[0],
  );
  expect(mockTranslate).toHaveBeenLastCalledWith('Thank you.', 'en', 'vi');
  expect(
    findNative(root, 'offlineTranslation.workbench.result.text'),
  ).toHaveLength(1);
  await act(async () => input().props.onChangeText('Xin chào.'));
  expect(
    findNative(root, 'offlineTranslation.workbench.result.text'),
  ).toHaveLength(0);
  await press(findNative(root, 'offlineTranslation.workbench.reverse')[0]);
  mockTranslate.mockResolvedValue('Hello.');
  await press(
    findNative(root, 'offlineTranslation.workbench.result.translate')[0],
  );
  expect(mockTranslate).toHaveBeenLastCalledWith('Xin chào.', 'vi', 'en');
});
