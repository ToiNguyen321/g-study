import { createStaticNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Alert, AppState, TextInput } from 'react-native';
import { act } from 'react-test-renderer';

import { translate } from '@/locales/i18n';
import { Text } from '@/presentation/components/text';
import { findNative, press, render } from '../../../../../test-utils/render';
import { OfflineTranslationScreen } from '../index';

let mockReady = false;
let mockProgress:
  | { completed: number; total: number; unit: string }
  | undefined;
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
      ...(mockProgress ? { downloadProgress: mockProgress } : {}),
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
      translate('offlineTranslation.confirmNetwork'),
      expect.any(Array),
    );
    await act(async () => {
      alert.mock.calls[0][2]?.[1]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenCalledWith(false);
    expect(
      findNative(root, 'offlineTranslation.downloadProgress'),
    ).toHaveLength(1);
    expect(
      findNative(root, 'offlineTranslation.downloadProgress.bar'),
    ).toHaveLength(0);
    expect(findNative(root, 'offlineTranslation.download')).toHaveLength(0);
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(0);
    mockProgress = { completed: 16, total: 64, unit: 'units' };
    await act(async () => {
      await new Promise(resolve => setTimeout(resolve, 550));
    });
    expect(
      findNative(root, 'offlineTranslation.downloadProgress.bar')[0].props
        .accessibilityValue.now,
    ).toBe(25);
    expect(root.findAllByType(Text).map(node => node.props.children)).toContain(
      'Đã tải: 25%',
    );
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
  mockProgress = undefined;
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

test('ready pack keeps the main screen concise and privacy details accessible on demand', async () => {
  mockReady = true;
  const before = mockDownload.mock.calls.length;
  const root = await render(<Navigation />);
  const copy = () => root.findAllByType(Text).map(node => node.props.t18n);
  expect(copy()).toContain('offlineTranslation.localDescription');
  expect(copy()).toContain('offlineTranslation.savedModel');
  expect(copy()).toContain('offlineTranslation.ready');
  expect(copy()).not.toContain('offlineTranslation.sizeEstimate');
  expect(copy()).not.toContain('offlineTranslation.telemetry');
  expect(copy()).not.toContain('offlineTranslation.disclaimer');
  expect(findNative(root, 'offlineTranslation.download')).toHaveLength(0);

  await press(findNative(root, 'offlineTranslation.information')[0]);
  expect(copy()).toEqual(
    expect.arrayContaining([
      'offlineTranslation.googleDescription',
      'offlineTranslation.sizeEstimate',
      'offlineTranslation.telemetry',
      'offlineTranslation.disclaimer',
    ]),
  );
  await press(findNative(root, 'offlineTranslation.information')[0]);
  expect(copy()).not.toContain('offlineTranslation.telemetry');
  expect(mockDownload).toHaveBeenCalledTimes(before);
});

test('mobile data download requires the explicit cellular choice', async () => {
  mockReady = false;
  const before = mockDownload.mock.calls.length;
  mockDownload.mockImplementationOnce(async () => {
    mockReady = true;
  });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const root = await render(<Navigation />);
    await press(findNative(root, 'offlineTranslation.download')[0]);
    expect(mockDownload).toHaveBeenCalledTimes(before);
    expect(alert.mock.calls[0][2]).toHaveLength(3);
    await act(async () => {
      alert.mock.calls[0][2]?.[2]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenLastCalledWith(true);
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(1);
  } finally {
    alert.mockRestore();
  }
});

test('Wi-Fi-only rejection clears loading and permits an explicit cellular retry', async () => {
  mockReady = false;
  mockDownload.mockRejectedValueOnce({ code: 'wifiRequired' });
  mockDownload.mockImplementationOnce(async () => {
    mockReady = true;
  });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  try {
    const root = await render(<Navigation />);
    await press(findNative(root, 'offlineTranslation.download')[0]);
    await act(async () => {
      alert.mock.calls[0][2]?.[1]?.onPress?.();
    });
    expect(root.findAllByType(Text).map(node => node.props.t18n)).toContain(
      'offlineTranslation.wifiRequired',
    );
    expect(findNative(root, 'offlineTranslation.download')).toHaveLength(1);
    expect(
      findNative(root, 'offlineTranslation.downloadProgress'),
    ).toHaveLength(0);
    await press(findNative(root, 'offlineTranslation.download')[0]);
    await act(async () => {
      alert.mock.calls[1][2]?.[2]?.onPress?.();
    });
    expect(mockDownload).toHaveBeenLastCalledWith(true);
    expect(findNative(root, 'offlineTranslation.remove')).toHaveLength(1);
  } finally {
    alert.mockRestore();
  }
});

test('backgrounding during phrase translation discards a late SDK result and preserves the input for retry', async () => {
  mockReady = true;
  let finish!: (text: string) => void;
  mockTranslate.mockImplementationOnce(
    () =>
      new Promise<string>(resolve => {
        finish = resolve;
      }),
  );
  const listeners = jest.spyOn(AppState, 'addEventListener');
  try {
    const root = await render(<Navigation />);
    const input = () =>
      root
        .findAllByType(TextInput)
        .find(
          node => node.props.testID === 'offlineTranslation.workbench.input',
        )!;
    await act(async () => input().props.onChangeText('QA background phrase.'));
    await press(
      findNative(root, 'offlineTranslation.workbench.result.translate')[0],
    );
    expect(mockTranslate).toHaveBeenLastCalledWith(
      'QA background phrase.',
      'en',
      'vi',
    );
    await act(async () => {
      AppState.currentState = 'background';
      for (const [event, listener] of listeners.mock.calls)
        if (event === 'change') listener('background');
      finish('Kết quả đã cũ.');
    });
    expect(
      findNative(root, 'offlineTranslation.workbench.result.text'),
    ).toHaveLength(0);
    expect(input().props.value).toBe('QA background phrase.');
  } finally {
    listeners.mockRestore();
  }
});
