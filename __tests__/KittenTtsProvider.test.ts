import * as kittenSdk from '@kittentts/react-native';
import * as fileSystem from 'react-native-fs';

import { createKittenSpeechProvider } from '@/infrastructure/media/kitten-tts';

const mockFiles = new Set<string>();
const mockPredownload = jest.fn<
  Promise<void>,
  [{ storageDirectory: string }]
>();
const mockDispose = jest.fn(async () => {});
const mockCreate = jest.fn(async () => ({ dispose: mockDispose }));
const modelSubdirectory = '/nano-int8';
const modelFile = modelSubdirectory + '/model.onnx';
const voicesFile = modelSubdirectory + '/voices.npz';
const mockClearModelCache = jest.fn(async (directory: string) => {
  mockFiles.delete(directory + modelFile);
  mockFiles.delete(directory + voicesFile);
});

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
    const sourceFiles = [...mockFiles].filter(file =>
      file.startsWith(source + '/'),
    );
    if (sourceFiles.length === 0) throw new Error('Source does not exist');
    if ([...mockFiles].some(file => file.startsWith(target + '/'))) {
      throw new Error('Destination already exists');
    }
    for (const file of sourceFiles) {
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
      directory: storageDirectory + modelSubdirectory,
      onnxPath: storageDirectory + modelFile,
      voicesPath: storageDirectory + voicesFile,
    }),
    predownload: (config: { storageDirectory: string }) =>
      mockPredownload(config),
    create: () => mockCreate(),
    clearModelCache: async ({
      storageDirectory,
    }: {
      storageDirectory: string;
    }) => mockClearModelCache(storageDirectory),
  },
  approximateDownloadBytes: () => 10,
  modelDisplayName: (model: string) => model || 'fixture model',
}));

const root = '/documents/KittenTTS';
const installed = root + '/NanoInt8-installed';
const staging = root + '/NanoInt8-staging';
function addModel(directory: string) {
  for (const file of [
    modelFile,
    voicesFile,
    '/CEPhonemizer/en_rules',
    '/CEPhonemizer/en_list',
  ]) {
    mockFiles.add(directory + file);
  }
}

function createProvider() {
  return createKittenSpeechProvider(
    {
      loadSdk: async () => kittenSdk,
      loadFileSystem: async () => fileSystem,
    },
    async input => {
      await mockPredownload({ storageDirectory: input.storageDirectory });
    },
  );
}

beforeEach(() => {
  mockFiles.clear();
  mockPredownload.mockReset();
  mockCreate.mockClear();
  mockDispose.mockClear();
  mockClearModelCache.mockClear();
});

test('first install promotes a verified download when there is no prior cache', async () => {
  mockPredownload.mockImplementationOnce(async ({ storageDirectory }) => {
    addModel(storageDirectory);
  });

  expect(await createProvider().install('NanoInt8', false, jest.fn())).toEqual({
    kind: 'right',
    value: undefined,
  });
  expect(mockFiles.has(installed + modelFile)).toBe(true);
  expect(mockFiles.has(staging + modelFile)).toBe(false);
  expect(mockClearModelCache).not.toHaveBeenCalled();
  expect(await createProvider().prepare('NanoInt8')).toMatchObject({
    kind: 'right',
  });
});

test('repair leaves the active model available after a partial download fails', async () => {
  addModel(installed);
  const provider = createProvider();
  expect(await provider.prepare('NanoInt8')).toMatchObject({ kind: 'right' });
  mockPredownload.mockImplementationOnce(async () => {
    mockFiles.add(staging + modelFile);
    throw new Error('Connection lost');
  });

  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'left',
    error: { code: 'offlineDownloadFailed' },
  });
  expect(mockDispose).not.toHaveBeenCalled();
  expect(mockFiles.has(staging + modelFile)).toBe(false);
  expect(await createProvider().prepare('NanoInt8')).toMatchObject({
    kind: 'right',
  });
});

test('repair retains the legacy cache when the downloaded model cannot initialize', async () => {
  addModel(root);
  mockPredownload.mockImplementationOnce(async ({ storageDirectory }) => {
    addModel(storageDirectory);
  });
  mockCreate.mockRejectedValueOnce(new Error('Invalid ONNX file'));

  const provider = createProvider();
  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'left',
    error: { code: 'offlineModelInvalid' },
  });
  expect(mockFiles.has(root + modelFile)).toBe(true);
  expect(mockFiles.has(installed + modelFile)).toBe(false);
  expect(await provider.prepare('NanoInt8')).toMatchObject({ kind: 'right' });
});

test('a verified replacement can open after restart and clears the legacy model', async () => {
  addModel(root);
  mockPredownload.mockImplementationOnce(async ({ storageDirectory }) => {
    addModel(storageDirectory);
  });

  const provider = createProvider();
  expect(await provider.install('NanoInt8', true, jest.fn())).toMatchObject({
    kind: 'right',
  });
  expect(mockFiles.has(root + modelFile)).toBe(false);
  expect(mockFiles.has(installed + modelFile)).toBe(true);
  expect(await createProvider().prepare('NanoInt8')).toMatchObject({
    kind: 'right',
  });
});

test('Settings can read installed model metadata while native download is still pending', async () => {
  let start!: () => void;
  const started = new Promise<void>(resolve => {
    start = resolve;
  });
  let finish!: () => void;
  mockPredownload.mockImplementationOnce(({ storageDirectory }) => {
    start();
    return new Promise<void>(resolve => {
      finish = () => {
        addModel(storageDirectory);
        resolve();
      };
    });
  });
  const provider = createProvider();
  const transfer = provider.install('NanoInt8', false, jest.fn());
  await started;
  // Metadata reads must not queue behind an unresponsive transfer: reopened UI
  // needs its model list and cancellation controls before native I/O settles.
  const catalog = await provider.models();
  expect(catalog.kind).toBe('right');
  if (catalog.kind === 'right')
    expect(
      catalog.value.find(model => model.id === 'NanoInt8')?.installed,
    ).toBe(false);
  finish();
  expect(await transfer).toMatchObject({ kind: 'right' });
});

test('an atomic model promotion racing a cache stat is a cache miss, not a broken Settings screen', async () => {
  addModel(installed);
  const stat = jest
    .spyOn(fileSystem, 'stat')
    .mockRejectedValueOnce(
      Object.assign(new Error('File renamed'), { code: 'ENOENT' }),
    );
  try {
    expect(await createProvider().models()).toMatchObject({ kind: 'right' });
  } finally {
    stat.mockRestore();
  }
});
