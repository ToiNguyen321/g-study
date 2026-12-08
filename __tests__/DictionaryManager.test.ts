import type { DictionaryLookup } from '@/domain/services/offline-dictionary';
import type {
  DictionaryDescriptor,
  DictionaryInstallerPort,
} from '@/domain/use-cases/dictionary/install';
import type { DictionaryRegistry } from '@/infrastructure/storage/dictionary-manager';
import { createDictionaryManager } from '@/infrastructure/storage/dictionary-manager';

const mockOpen = jest.fn();
jest.mock('@/infrastructure/storage/open-dictionary', () => ({
  openDictionary: (...args: unknown[]) => mockOpen(...args),
}));
const full: DictionaryDescriptor = {
  id: 'dictionary-full',
  version: '1',
  schemaVersion: 1,
  targetLanguage: 'en',
  explanationLanguage: 'vi',
  url: 'https://dictionary.invalid/full.sqlite',
  sha256: 'f'.repeat(64),
  downloadBytes: 100,
  installedBytes: 100,
  entryCount: 2,
  source: 'QA Full',
  sourceVersion: 'fixture-1',
  license: 'Project-authored fixture',
  attribution: 'QA',
};
const basic = {
  ...full,
  id: 'dictionary-basic',
  sha256: 'b'.repeat(64),
  source: 'QA Basic',
};
let openCount = 0;
let maxOpenCount = 0;
let fullResult: DictionaryLookup;
let fullGate: Promise<DictionaryLookup> | undefined;
const basicResult: DictionaryLookup = {
  kind: 'match',
  senses: [{ id: 'basic-1', meaning: 'nghĩa Basic', source: 'QA' }],
};

beforeEach(() => {
  jest.useFakeTimers();
  openCount = 0;
  maxOpenCount = 0;
  fullGate = undefined;
  fullResult = {
    kind: 'match',
    senses: [{ id: 'full-1', meaning: 'nghĩa Full', source: 'QA' }],
  };
  mockOpen.mockReset().mockImplementation(async (path: string) => {
    maxOpenCount = Math.max(maxOpenCount, ++openCount);
    const value = path.includes('basic') ? basicResult : fullResult;
    return {
      close: jest.fn(() => {
        openCount--;
      }),
      lookup: {
        lookup: async () =>
          path.includes('basic') ? basicResult : fullGate ?? value,
        batchLookup: async (terms: readonly string[]) => terms.map(() => value),
      },
    };
  });
});
afterEach(() => {
  jest.runOnlyPendingTimers();
  jest.useRealTimers();
});

function fixture(
  installed = true,
  corrupt = false,
  download: DictionaryInstallerPort['download'] = async () =>
    '/qa/staging.sqlite',
) {
  let record: Awaited<ReturnType<DictionaryRegistry['read']>> = installed
    ? {
        id: full.id,
        version: '1',
        path: '/qa/full.sqlite',
        sha256: full.sha256,
      }
    : null;
  const registry: DictionaryRegistry = {
    read: async () => record,
    isManagedPath: async () => true,
    clear: async () => {
      record = null;
    },
    removeFile: jest.fn(async () => {}),
  };
  const port: DictionaryInstallerPort = {
    download,
    freeBytes: async () => 1000,
    size: async () => 100,
    hash: async path =>
      path.includes('basic')
        ? basic.sha256
        : corrupt
        ? 'c'.repeat(64)
        : full.sha256,
    verify: async () => true,
    promote: async () => {},
    discard: async () => {},
  };
  const path = jest.fn(async () => '/bundle/basic.sqlite');
  const manager = createDictionaryManager([full], registry, port, {
    descriptor: basic,
    path,
  });
  return { manager, path, port, registry };
}

test('Basic is lazy and ready on first offline lookup without any Full install', async () => {
  const { manager, path } = fixture(false);
  expect(mockOpen).not.toHaveBeenCalled();
  expect(path).not.toHaveBeenCalled();
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(manager.activePack()).toBe('basic');
  expect(mockOpen).toHaveBeenCalledTimes(1);
  expect(maxOpenCount).toBe(1);
});
test('valid Full has priority and never opens Basic alongside it', async () => {
  const { manager, path } = fixture();
  expect((await (await manager.lookup()).lookup('habit')).kind).toBe('match');
  expect(manager.activePack()).toBe('full');
  expect(path).not.toHaveBeenCalled();
  expect(maxOpenCount).toBe(1);
});
test('corrupt Full hash falls back to Basic without deleting its registry or user data', async () => {
  const { manager, registry } = fixture(true, true);
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(manager.activePack()).toBe('basic');
  expect((await registry.read())?.id).toBe(full.id);
  expect(mockOpen.mock.calls.map(([path]) => path)).toEqual([
    '/bundle/basic.sqlite',
  ]);
});
test('Full open/schema failure falls back to Basic', async () => {
  const { manager } = fixture();
  mockOpen.mockImplementationOnce(async () => {
    throw Error('Invalid schema');
  });
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(manager.activePack()).toBe('basic');
});
test('query error closes Full before retrying the same lookup on Basic', async () => {
  const { manager } = fixture();
  fullResult = { kind: 'error' };
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(manager.activePack()).toBe('basic');
  expect(maxOpenCount).toBe(1);
  expect(openCount).toBe(1);
});
test('a missing term in valid Full is not searched in a second database', async () => {
  const { manager, path } = fixture();
  fullResult = { kind: 'missing' };
  expect(await (await manager.lookup()).lookup('unknown')).toEqual({
    kind: 'missing',
  });
  expect(path).not.toHaveBeenCalled();
  expect(manager.activePack()).toBe('full');
});
test('removing Full switches subsequent lookup to Basic and invalidates the old wrapper', async () => {
  const { manager, registry } = fixture();
  const old = await manager.lookup();
  await manager.remove(full.id);
  expect(await old.lookup('habit')).toEqual({ kind: 'unavailable' });
  expect(await registry.read()).toBeNull();
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(maxOpenCount).toBe(1);
});
test('removing a corrupt Full while Basic is active renews its wrapper without stale results', async () => {
  const { manager } = fixture(true, true);
  const old = await manager.lookup();
  await manager.remove(full.id);
  expect(await old.lookup('habit')).toEqual({ kind: 'unavailable' });
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(maxOpenCount).toBe(1);
});
test('Full install waits for an in-flight query lease before closing the database', async () => {
  const { manager } = fixture();
  let release!: (result: DictionaryLookup) => void;
  fullGate = new Promise(resolve => {
    release = resolve;
  });
  const db = await manager.lookup();
  const query = db.lookup('habit');
  const install = manager.install(
    full.id,
    () => {},
    new AbortController().signal,
  );
  await Promise.resolve();
  expect(openCount).toBe(1);
  release(fullResult);
  await query;
  expect(await install).toEqual({ kind: 'ready' });
  expect(openCount).toBe(0);
});

test('Basic stays queryable during Full download and a canceled download preserves its active handle', async () => {
  let cancelDownload!: () => void;
  let started!: () => void;
  const downloading = new Promise<void>(resolve => {
    started = resolve;
  });
  const { manager } = fixture(false, false, async () => {
    started();
    await new Promise<void>(resolve => {
      cancelDownload = resolve;
    });
    return '/qa/staging.sqlite';
  });
  const basicLookup = await manager.lookup();
  const controller = new AbortController();
  const installation = manager.install(full.id, () => {}, controller.signal);
  await downloading;
  expect(await (await manager.lookup()).lookup('habit')).toEqual(basicResult);
  expect(manager.activePack()).toBe('basic');
  controller.abort();
  cancelDownload();
  expect(await installation).toEqual({ kind: 'canceled' });
  expect(await basicLookup.lookup('habit')).toEqual(basicResult);
  expect(maxOpenCount).toBe(1);
});

test('an update keeps Full lookup available during download and closes it only before SQLite verification', async () => {
  let finishDownload!: () => void;
  let started!: () => void;
  const downloading = new Promise<void>(resolve => {
    started = resolve;
  });
  const { manager, port } = fixture(true, false, async () => {
    started();
    await new Promise<void>(resolve => {
      finishDownload = resolve;
    });
    return '/qa/staging.sqlite';
  });
  const previous = await manager.lookup();
  const verification = jest
    .spyOn(port, 'verify')
    .mockImplementation(async () => {
      expect(openCount).toBe(0);
      expect(await previous.lookup('habit')).toEqual({ kind: 'unavailable' });
      return true;
    });
  const installation = manager.install(
    full.id,
    () => {},
    new AbortController().signal,
  );
  await downloading;
  expect(await previous.lookup('habit')).toEqual(fullResult);
  expect(openCount).toBe(1);
  finishDownload();
  expect(await installation).toEqual({ kind: 'ready' });
  expect(verification).toHaveBeenCalledTimes(1);
  expect(maxOpenCount).toBe(1);
});
