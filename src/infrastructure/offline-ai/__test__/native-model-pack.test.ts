import { createNativeModelPackInstaller } from '../native-model-pack';
import type { PinnedModelPack } from '../model-pack';
import { modelPackMetadata } from '../model-pack-storage';

const mockGeneration = 'model_fixture_' + 'a'.repeat(32);
const mockReadGeneration = jest.fn<Promise<string | null>, [string]>(
  async () => mockGeneration,
);
const mockHash = jest.fn<Promise<string>, [string, string]>();
const mockStat = jest.fn();
const mockReadFile = jest.fn();
const mockSmoke = jest.fn(async () => {});

jest.mock('@/specs/NativeGStudyMedia', () => ({
  offlineModelRoot: async () => '/private-models',
  readOfflineModelGeneration: (id: string) => mockReadGeneration(id),
}));
jest.mock('react-native-fs', () => ({
  stat: (filename: string) => mockStat(filename),
  hash: (filename: string, algorithm: string) => mockHash(filename, algorithm),
  readFile: (filename: string) => mockReadFile(filename),
}));

const pack: PinnedModelPack = {
  id: 'fixture',
  version: '1',
  engine: 'fixture-engine',
  language: 'en',
  revision: 'b'.repeat(40),
  license: 'QA fixture',
  notice: 'QA only',
  provenance: 'synthetic',
  hosts: ['models.example'],
  files: [
    {
      name: 'model.bin',
      url: `https://models.example/${'b'.repeat(40)}/model.bin`,
      bytes: 128,
      sha256: 'c'.repeat(64),
      format: 'bin',
    },
  ],
};

beforeEach(() => {
  jest.clearAllMocks();
  mockReadGeneration.mockResolvedValue(mockGeneration);
  mockHash.mockResolvedValue(pack.files[0].sha256);
  mockReadFile.mockResolvedValue(modelPackMetadata(pack));
  mockStat.mockImplementation(async (filename: string) => ({
    isFile: () => true,
    size: filename.endsWith('pack-info.json') ? 512 : 128,
  }));
});

async function installer(catalog: readonly PinnedModelPack[] = [pack]) {
  const result = await createNativeModelPackInstaller(
    catalog,
    {
      smokeTest: mockSmoke,
      inUse: () => false,
    },
    undefined,
    async () => jest.requireMock('react-native-fs'),
  );
  if (!result) throw new Error('Expected supported fixture installer.');
  return result;
}

describe('installed model integrity', () => {
  it('reuses the verified installed generation after its download repository changes', async () => {
    // The installed metadata comes from the old catalog. Hosting is not model identity.
    const migrated = {
      ...pack,
      hosts: ['github.com', 'release-assets.githubusercontent.com'],
      files: pack.files.map(file => ({
        ...file,
        url: `https://github.com/ToiNguyen321/g-study-assets/releases/download/${pack.version}-${pack.revision}/${file.name}`,
      })),
    };
    const models = await installer([migrated]);

    await expect(models.read(pack.id)).resolves.toMatchObject({
      kind: 'ready',
      generation: mockGeneration,
      version: pack.version,
    });
    expect(mockHash).toHaveBeenCalled();
    expect(mockSmoke).not.toHaveBeenCalled();
  });

  it('verifies bytes before reporting ready without opening the engine', async () => {
    const models = await installer();

    await expect(models.read(pack.id)).resolves.toMatchObject({
      kind: 'ready',
      generation: mockGeneration,
      bytes: 640,
    });
    expect(mockHash).toHaveBeenCalledWith(
      `/private-models/${mockGeneration}/model.bin`,
      'sha256',
    );
    expect(mockSmoke).not.toHaveBeenCalled();
  });

  it('rejects corruption even when the file size has not changed', async () => {
    mockHash.mockResolvedValueOnce('0'.repeat(64));
    const models = await installer();

    await expect(models.read(pack.id)).resolves.toEqual({ kind: 'corrupt' });
  });

  it('does not return a stale path if removal commits during verification', async () => {
    mockReadGeneration
      .mockResolvedValueOnce(mockGeneration)
      .mockResolvedValueOnce(null);
    const models = await installer();

    await expect(models.read(pack.id)).resolves.toEqual({ kind: 'missing' });
  });

  it('reports missing resources without reading files or initializing a model', async () => {
    mockReadGeneration.mockResolvedValueOnce(null);
    const models = await installer();

    await expect(models.read(pack.id)).resolves.toEqual({ kind: 'missing' });
    expect(mockStat).not.toHaveBeenCalled();
    expect(mockSmoke).not.toHaveBeenCalled();
  });
});
