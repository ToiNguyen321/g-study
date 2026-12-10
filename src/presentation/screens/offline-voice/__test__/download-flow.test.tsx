import { act } from 'react-test-renderer';

import App from '../../../../../App';
import type { OfflineSpeechProvider } from '@/domain/services/offline-tts-ports';
import { translate } from '@/locales/i18n';
import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import {
  findNative,
  press,
  render,
  skipOnboarding,
} from '../../../../../test-utils/render';

const mockDatabase = openTestDatabase();
const mockInstall = jest.fn<
  ReturnType<OfflineSpeechProvider['install']>,
  Parameters<OfflineSpeechProvider['install']>
>();
jest.mock('@/infrastructure/storage/open-local-database', () => ({
  openLocalDatabase: async () => mockDatabase.database,
}));
// Only the native provider is replaced. The application coordinator, scoped DI,
// screen, navigation, overlays and SQLite repository run normally.
jest.mock('@/infrastructure/media/kitten-tts', () => ({
  createKittenSpeechProvider: () => ({
    models: async () => ({
      kind: 'right',
      value: ['NanoInt8', 'Micro'].map(id => ({
        id,
        name: id,
        installed: false,
        downloadBytes: 1024,
        modelBytes: 0,
        phonemizerBytes: 0,
      })),
    }),
    install: (...args: Parameters<OfflineSpeechProvider['install']>) =>
      mockInstall(...args),
    prepare: async () => ({ kind: 'right', value: undefined }),
    remove: async () => ({ kind: 'right', value: undefined }),
    hasAudioSpace: async () => ({ kind: 'right', value: true }),
  }),
}));
afterAll(() => mockDatabase.close());

test('reopening Settings shows the existing transfer and cancellation waits for native settlement, then allows another model', async () => {
  let finish!: (
    result: Awaited<ReturnType<OfflineSpeechProvider['install']>>,
  ) => void;
  let signal!: AbortSignal;
  let progress!: (value: { bytesWritten: number }) => void;
  mockInstall.mockImplementationOnce((_, __, report, active) => {
    signal = active!;
    progress = report;
    return new Promise(resolve => {
      finish = resolve;
    });
  });
  const root = await render(<App />);
  await skipOnboarding(root);
  const tap = async (id: string) => {
    const node = findNative(root, id)[0];
    if (!node) throw new Error(`Missing ${id}`);
    await press(node);
  };
  await tap('navigation.tab.settings');
  await tap('settings.audio.offline');
  await tap('offlineTts.download.NanoInt8');
  await tap('offlineTts.confirm');
  await act(async () => progress({ bytesWritten: 512 }));
  expect(mockInstall).toHaveBeenCalledTimes(1);
  await tap('offlineTts.header.back');
  await tap('settings.audio.offline');
  expect(findNative(root, 'offlineTts.cancelDownload.NanoInt8')).toHaveLength(
    1,
  );
  await tap('offlineTts.cancelDownload.NanoInt8');
  expect(signal.aborted).toBe(true);
  expect(
    findNative(root, 'offlineTts.cancelDownload.NanoInt8')[0].props
      .accessibilityState.disabled,
  ).toBe(true);
  expect(
    findNative(root, 'offlineTts.download.Micro')[0].props.accessibilityState
      .disabled,
  ).toBe(true);
  await act(async () =>
    finish({ kind: 'left', error: { code: 'offlineDownloadCancelled' } }),
  );
  expect(findNative(root, 'offlineTts.cancelDownload.NanoInt8')).toHaveLength(
    0,
  );
  expect(
    findNative(root, 'offlineTts.download.Micro')[0].props.accessibilityState
      .disabled,
  ).toBe(false);
  expect(
    root.findAll(
      node =>
        node.props.children === translate('offlineTts.error.downloadCancelled'),
    ).length,
  ).toBeGreaterThan(0);
  mockInstall.mockResolvedValueOnce({ kind: 'right', value: undefined });
  await tap('offlineTts.download.Micro');
  await tap('offlineTts.confirm');
  expect(mockInstall).toHaveBeenCalledTimes(2);
});
