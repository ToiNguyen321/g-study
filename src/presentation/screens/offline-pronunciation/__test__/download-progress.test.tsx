import { createStaticNavigation } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Alert } from 'react-native';
import { act } from 'react-test-renderer';

import type { DownloadProgress } from '@/domain/services/download-progress';
import { Text } from '@/presentation/components/text';
import { findNative, press, render } from '../../../../../test-utils/render';
import { OfflinePronunciationScreen } from '../index';

let mockReady = false;
const mockInstall = jest.fn();
jest.mock('@/di/pronunciation', () => ({
  pronunciationResources: {
    preparing: false,
    qaPreview: true,
    downloadBytes: 2097152,
    status: async () => ({
      supported: true,
      resource: mockReady ? 'ready' : 'missing',
    }),
    install: (...args: unknown[]) => mockInstall(...args),
  },
}));
const Stack = createNativeStackNavigator({
  screens: { Resources: OfflinePronunciationScreen },
});
const Navigation = createStaticNavigation(Stack);

test('resource card displays measured bytes and separates verification from downloading', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let phase!: (state: string) => void;
  let progress!: (value: DownloadProgress) => void;
  let finish!: (result: string) => void;
  mockInstall.mockImplementationOnce(
    (_signal, _cellular, onState, onProgress) => {
      phase = onState;
      progress = onProgress;
      return new Promise(resolve => {
        finish = resolve;
      });
    },
  );
  try {
    const root = await render(<Navigation />);
    expect(mockInstall).not.toHaveBeenCalled();
    await press(findNative(root, 'pronunciation.download')[0]);
    await act(async () => {
      alert.mock.calls[0][2]?.[1]?.onPress?.();
    });
    await act(async () =>
      progress({ completed: 1048576, total: 2097152, unit: 'bytes' }),
    );
    expect(
      findNative(root, 'pronunciation.downloadProgress.bar')[0].props
        .accessibilityValue.now,
    ).toBe(50);
    expect(root.findAllByType(Text).map(node => node.props.children)).toContain(
      'Đã tải: 1.0 / 2.0 MiB · 50%',
    );
    await act(async () => phase('verifying'));
    expect(findNative(root, 'pronunciation.downloadProgress')).toHaveLength(0);
    expect(findNative(root, 'pronunciation.models.phase')).toHaveLength(1);
    await act(async () => {
      mockReady = true;
      finish('ready');
    });
    expect(findNative(root, 'pronunciation.remove')).toHaveLength(1);
    expect(findNative(root, 'pronunciation.models.phase')).toHaveLength(0);
  } finally {
    alert.mockRestore();
  }
});
