import { createKittenSpeechProvider } from '@/infrastructure/media/kitten-tts';

const mockFiles = new Set<string>();
const mockPredownload = jest.fn<
  Promise<void>,
  [{ storageDirectory: string }]
>();
const mockDispose = jest.fn(async () => {});
const mockCreate = jest.fn(async () => ({ dispose: mockDispose }));

jest.mock('react-native-fs', () => ({
  DocumentDirectoryPath: '/documents',
  exists: async (path: string) =>
    [...mockFiles].some(file => file === path || file.startsWith(path + '/')),
  stat: async () => ({ size: 1 }),
  getFSInfo: async () => ({ freeSpace: 1_000 }),
  unlink: async (path: string) => {
    for (const file of mockFiles) {
      if (file === path || file.startsWith(path + '/')) mockFiles.delete(file);
    }
  },
  moveFile: async (source: string, target: string) => {
    for (const file of [...mockFiles]) {
      if (!file.startsWith(source + '/')) continue;
      mockFiles.delete(file);
      mockFiles.add(target + file.slice(source.length));
    }
  },
}));

jest.mock('@kittentts/react-native', () => ({
  KittenModel: { NanoInt8: 'nano-int8' },
  CEPhonemizer: jest.fn(() => ({ dispose: jest.fn() })),
  KittenTTS: {
    getModelCacheInfo: async ({
      storageDirectory,
    }: {
      storageDirectory: string;
    }) => ({
      onnxPath: storageDirectory + '/model.onnx',
      voicesPath: storageDirectory + '/voices.npz',
    }),
    predownload: (config: { storageDirectory: string }) =>
      mockPredownload(config),
    create: () => mockCreate(),
    clearModelCache: async ({
      storageDirectory,
    }: {
      storageDirectory: string;
    }) => {
      mockFiles.delete(storageDirectory + '/model.onnx');
      mockFiles.delete(storageDirectory + '/voices.npz');
    },
  },
  approximateDownloadBytes: () => 10,
}));

const root = '/documents/KittenTTS';
const installed = root + '/NanoInt8-installed';
const staging = root + '/NanoInt8-staging';

function addModel(directory: string) {
  for (const file of [
    'model.onnx',
    'voices.npz',
    'CEPhonemizer/en_rules',
    'CEPhonemizer/en_list',
  ]) {
    mockFiles.add(directory + '/' + file);
  }
}

beforeEach(() => {
  mockFiles.clear();
  mockPredownload.mockReset();
  mockCreate.mockClear();
  mockDispose.mockClear();
});

test('repair leaves the active model available after a partial download fails', async () => {
  addModel(installed);
  const provider = createKittenSpeechProvider();
  expect(await provider.prepare('NanoInt8')).toMatchObject({ kind: 'right' });
  mockPredownload.mockImplementationOnce(async () => {
    mockFiles.add(staging + '/model.onnx');
    throw new Error('Connection lost');
  });

  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'left',
    error: { code: 'offlineDownloadFailed' },
  });
  expect(mockDispose).not.toHaveBeenCalled();
  expect(mockFiles.has(staging + '/model.onnx')).toBe(false);
  expect(await createKittenSpeechProvider().prepare('NanoInt8')).toMatchObject({
    kind: 'right',
  });
});

test('repair retains the legacy cache when the downloaded model cannot initialize', async () => {
  addModel(root);
  mockPredownload.mockImplementationOnce(async ({ storageDirectory }) => {
    addModel(storageDirectory);
  });
  mockCreate.mockRejectedValueOnce(new Error('Invalid ONNX file'));

  const provider = createKittenSpeechProvider();
  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'left',
    error: { code: 'offlineModelInvalid' },
  });
  expect(mockFiles.has(root + '/model.onnx')).toBe(true);
  expect(mockFiles.has(installed + '/model.onnx')).toBe(false);
  expect(await provider.prepare('NanoInt8')).toMatchObject({ kind: 'right' });
});

test('a verified replacement can open after restart and clears the legacy model', async () => {
  addModel(root);
  mockPredownload.mockImplementationOnce(async ({ storageDirectory }) => {
    addModel(storageDirectory);
  });

  const provider = createKittenSpeechProvider();
  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'right',
  });
  expect(mockFiles.has(root + '/model.onnx')).toBe(false);
  expect(mockFiles.has(installed + '/model.onnx')).toBe(true);
  expect(await createKittenSpeechProvider().prepare('NanoInt8')).toMatchObject({
    kind: 'right',
  });
});
