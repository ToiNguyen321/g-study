import { createDictionaryFiles } from '@/infrastructure/storage/dictionary-files';
import { dictionaryRegistryMigration } from '@/data/datasources/local/sqlite/migrations/021-dictionary-registry';
import nativeMedia from '@/specs/NativeGStudyMedia';
import { openTestDatabase } from '../test-utils/open-test-database';

const mockFiles = new Set<string>();
const root = '/qa/Documents/gstudy-dictionary';
const filename = `qa-${'a'.repeat(64)}.sqlite`;

jest.mock('@/specs/NativeGStudyMedia', () => ({
  __esModule: true,
  default: {
    isManagedDictionaryPath: jest.fn(
      async (path: string) =>
        path === '/qa/Documents/gstudy-dictionary' || mockFiles.has(path),
    ),
  },
}));
const fileSystem = {
  DocumentDirectoryPath: '/qa/Documents',
  mkdir: async () => {},
  exists: async (path: string) => mockFiles.has(path),
  stat: async (path: string) => ({
    path,
    size: 32768,
    originalFilepath: 'NOT_SUPPORTED_ON_IOS',
    isFile: () => mockFiles.has(path),
  }),
  readDir: async () =>
    [...mockFiles].map(path => ({
      name: path.slice(path.lastIndexOf('/') + 1),
      path,
    })),
  unlink: async (path: string) => {
    mockFiles.delete(path);
  },
};

afterEach(() => {
  mockFiles.clear();
  jest.clearAllMocks();
});

test('T18 accepts a real native-approved path when RNFS originalFilepath is unsupported on iOS', async () => {
  const db = openTestDatabase();
  try {
    await db.database.execute(dictionaryRegistryMigration[0]);
    const path = `${root}/${filename}`;
    mockFiles.add(path);
    await db.database.execute(
      'INSERT INTO dictionary_registry VALUES (1, ?, ?, ?, ?)',
      ['qa', '1', filename, 'a'.repeat(64)],
    );
    const { registry } = await createDictionaryFiles(
      db.database,
      async () => {
        throw new Error('No download expected');
      },
      // This path exercises registry recovery only; unrelated RNFS methods are deliberately absent.
      async () => fileSystem as unknown as typeof import('react-native-fs'),
    );
    expect(await registry.isManagedPath(path)).toBe(true);
    expect(nativeMedia!.isManagedDictionaryPath).toHaveBeenCalledWith(path);
    expect(await registry.read()).toMatchObject({ id: 'qa', path });
    expect(mockFiles.has(path)).toBe(true);
    expect(await registry.isManagedPath(`${root}/../outside.sqlite`)).toBe(
      false,
    );
  } finally {
    db.close();
  }
});
