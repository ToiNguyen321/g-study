import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
  readdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { learningPackFixture } from '../../../../test-utils/learning-pack-fixture';
import { openLearningPack, cleanupLearningPackStages } from '../learning-pack';

const mockCache = mkdtempSync(join(tmpdir(), 'gstudy-t30-pack-adapter-'));
let mockEnvelope = '';
const mockDownload = jest.fn(async (id: string, ..._args: unknown[]) => {
  const folder = join(mockCache, `gstudy-learning-pack-${id}`);
  mkdirSync(folder);
  const file = join(folder, 'envelope.json');
  writeFileSync(file, mockEnvelope);
  return file;
});
jest.mock('@/specs/NativeGStudyMedia', () => ({
  __esModule: true,
  default: {
    downloadLearningPack: (id: string, ...args: unknown[]) =>
      mockDownload(id, ...args),
    learningTransferBytes: async () => 0,
    cancelLearningTransfer: async () => {},
  },
}));
jest.mock('@/infrastructure/storage/learning-files', () => ({
  loadLearningFileSystem: async () => jest.requireMock('react-native-fs'),
}));
jest.mock('react-native-fs', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  return {
    get CachesDirectoryPath() {
      return mockCache;
    },
    read: async (file: string, length: number, offset: number) =>
      fs
        .readFileSync(file)
        .subarray(offset, offset + length)
        .toString('utf8'),
    exists: async (file: string) => fs.existsSync(file),
    unlink: async (file: string) => fs.rmSync(file, { recursive: true }),
    readDir: async (root: string) =>
      fs.readdirSync(root).map((name: string) => ({
        name,
        path: path.join(root, name),
        isDirectory: () => fs.statSync(path.join(root, name)).isDirectory(),
      })),
  };
});

beforeEach(() => {
  mockDownload.mockClear();
});
afterAll(() => rmSync(mockCache, { recursive: true, force: true }));

test('reads verified extraction incrementally and preserves original UTF-8 payload bytes, then removes its own stage', async () => {
  const f = learningPackFixture();
  mockEnvelope = f.envelope;
  const progress = jest.fn();
  const stage = await openLearningPack(
    f.pack,
    new AbortController().signal,
    progress,
  );
  const records = [];
  for await (const record of stage.records) records.push(record);
  expect(records).toEqual(f.records);
  expect(progress).toHaveBeenLastCalledWith(f.pack.byteLength);
  expect(mockDownload.mock.calls[0].slice(1)).toEqual([
    `https://raw.githubusercontent.com/ToiNguyen321/g-study-assets/main/${f.pack.path}`,
    f.pack.byteLength,
    f.pack.sha256,
    f.pack.uncompressedByteLength,
  ]);
  await stage.close();
  expect(readdirSync(mockCache)).toEqual([]);
});
test.each(['header', 'footer', 'base64', 'extra'])(
  'rejects malformed %s before accepting the envelope',
  async kind => {
    const f = learningPackFixture();
    mockEnvelope =
      kind === 'header'
        ? f.envelope.replace('schemaVersion":1', 'schemaVersion":2')
        : kind === 'footer'
        ? f.envelope.slice(0, -3)
        : kind === 'base64'
        ? f.envelope.replace(
            /"payloadBase64":"[^"]+"/,
            '"payloadBase64":"@@@="',
          )
        : f.envelope + '{}\n';
    const stage = await openLearningPack(
      { ...f.pack, uncompressedByteLength: Buffer.byteLength(mockEnvelope) },
      new AbortController().signal,
      () => {},
    );
    try {
      await expect(
        (async () => {
          const records: unknown[] = [];
          for await (const record of stage.records) records.push(record);
          return records;
        })(),
      ).rejects.toThrow();
    } finally {
      await stage.close();
    }
  },
);
test('restart cleanup removes only owned inactive stages and keeps other cache content', async () => {
  const owned = join(mockCache, 'gstudy-learning-pack-learning_orphan'),
    other = join(mockCache, 'keep-user-data');
  mkdirSync(owned);
  mkdirSync(other);
  writeFileSync(join(other, 'keep'), 'unchanged');
  await cleanupLearningPackStages();
  expect(existsSync(owned)).toBe(false);
  expect(readFileSync(join(other, 'keep'), 'utf8')).toBe('unchanged');
});
