import { createModelPackInstaller } from '../model-pack';
import type { PinnedModelPack } from '../model-pack';
import { createModelPackStorage } from '../model-pack-storage';

const revision = 'a'.repeat(40);
const checksum = 'b'.repeat(64);
const pack: PinnedModelPack = {
  id: 'test-engine',
  version: 'v1',
  engine: 'engine-v1',
  language: 'en',
  revision,
  license: 'fixture',
  notice: 'fixture notice',
  provenance: 'fixture source',
  hosts: ['models.example', 'cdn.example'],
  files: [
    {
      name: 'model.bin',
      url: `https://models.example/resolve/${revision}/model.bin`,
      bytes: 128,
      sha256: checksum,
      format: 'fixture-bin',
    },
  ],
};
const selection = { id: pack.id, version: pack.version, confirmedBytes: 128 };

function fixture(descriptor = pack) {
  const old = 'model_test-engine_' + 'c'.repeat(32);
  const next = 'model_test-engine_' + 'd'.repeat(32);
  const abandoned = 'stage_test-engine_' + 'e'.repeat(32);
  const unrelated = 'stage_another-engine_' + 'e'.repeat(32);
  const entries = new Set([old, abandoned, unrelated]);
  let active = old;

  const files = {
    freeBytes: jest.fn(async () => 1024),
    readActive: jest.fn(async (_id: string) => active),
    listNames: async () => [...entries],
    createStage: async (id: string) => {
      const entry = 'stage_' + id + '_' + 'd'.repeat(32);
      entries.add(entry);
      return entry;
    },
    removeDirectory: async (entry: string) => {
      entries.delete(entry);
    },
    writeMetadata: jest.fn(async () => {}),
    measure: jest.fn(async () => ({ bytes: 128, sha256: checksum })),
    renameDirectory: async (from: string, to: string) => {
      if (!entries.delete(from)) throw new Error('Missing stage');
      entries.add(to);
    },
    replaceActive: jest.fn(async (_id: string, entry: string) => {
      active = entry;
    }),
  };
  const runtime = {
    download: jest.fn<
      ReturnType<import('../model-pack').ModelPackStorage['download']>,
      Parameters<import('../model-pack').ModelPackStorage['download']>
    >(async input => {
      expect(input.maxBytes).toBe(128);
      expect(input.wifiOnly).toBe(true);
      expect(input.redirectHosts).toEqual(descriptor.hosts);
    }),
    smokeTest: jest.fn(async () => {}),
    inUse: jest.fn(() => false),
  };
  const storage = createModelPackStorage(files, runtime);
  const install = createModelPackInstaller([descriptor], storage, 128);
  return {
    old,
    next,
    abandoned,
    unrelated,
    entries,
    active: () => active,
    files,
    runtime,
    storage,
    install,
  };
}

test('repairs owned orphans then stages, verifies and activates a pinned file', async () => {
  const testPack = fixture();
  const states: string[] = [];
  await expect(
    testPack.install(selection, state => states.push(state)),
  ).resolves.toBe('ready');
  expect(states).toEqual(['downloading', 'verifying', 'installing']);
  expect(testPack.active()).toBe(testPack.next);
  expect(testPack.entries.has(testPack.old)).toBe(true);
  expect(testPack.entries.has(testPack.abandoned)).toBe(false);
  expect(testPack.entries.has(testPack.unrelated)).toBe(true);
});

test('checksum and registry failures preserve the live generation', async () => {
  const testPack = fixture();
  testPack.files.measure.mockResolvedValueOnce({
    bytes: 128,
    sha256: '0'.repeat(64),
  });
  await expect(testPack.install(selection, () => {})).resolves.toBe(
    'invalidPack',
  );
  expect(testPack.files.replaceActive).not.toHaveBeenCalled();
  testPack.files.replaceActive.mockRejectedValueOnce(
    new Error('registry write'),
  );
  await expect(testPack.install(selection, () => {})).resolves.toBe('error');
  expect(testPack.active()).toBe(testPack.old);
  expect(testPack.entries.has(testPack.next)).toBe(true);
  await testPack.storage.recover(pack);
  expect(testPack.entries.has(testPack.next)).toBe(false);
});

test('arbitrates duplicate downloads and keeps the old generation when canceled', async () => {
  const testPack = fixture();
  const abortController = new AbortController();
  let notifyStarted!: () => void;
  let finish!: () => void;
  const started = new Promise<void>(resolve => {
    notifyStarted = resolve;
  });
  testPack.runtime.download.mockImplementationOnce(
    () =>
      new Promise<void>(resolve => {
        finish = resolve;
        notifyStarted();
      }),
  );
  const installing = testPack.install(
    selection,
    () => {},
    abortController.signal,
  );
  await started;
  await expect(testPack.install(selection, () => {})).resolves.toBe('busy');
  abortController.abort();
  await expect(testPack.install(selection, () => {})).resolves.toBe('busy');
  finish();
  await expect(installing).resolves.toBe('canceled');
  expect(testPack.active()).toBe(testPack.old);
});

test('rejects traversal and insufficient space before downloading', async () => {
  const unsafe = fixture({
    ...pack,
    files: [{ ...pack.files[0], name: '../model.bin' }],
  });
  await expect(unsafe.install(selection, () => {})).resolves.toBe(
    'invalidPack',
  );
  expect(unsafe.runtime.download).not.toHaveBeenCalled();

  const testPack = fixture();
  testPack.files.freeBytes.mockResolvedValueOnce(255);
  await expect(testPack.install(selection, () => {})).resolves.toBe('noSpace');
  expect(testPack.runtime.download).not.toHaveBeenCalled();
});

test('GitHub release accepts the exact version plus full hash tag, rejects other tags', async () => {
  const github = {
    ...pack,
    hosts: ['github.com', 'cdn.example'],
    files: [
      {
        ...pack.files[0],
        url: `https://github.com/owner/repo/releases/download/${pack.version}-${revision}/model.bin`,
      },
    ],
  };
  await expect(fixture(github).install(selection, () => {})).resolves.toBe(
    'ready',
  );
  for (const tag of [
    `${pack.version}-${'f'.repeat(40)}`,
    `${pack.version}-${revision}-extra`,
    'latest',
  ]) {
    const wrong = {
      ...github,
      files: [
        {
          ...github.files[0],
          url: `https://github.com/owner/repo/releases/download/${tag}/model.bin`,
        },
      ],
    };
    await expect(fixture(wrong).install(selection, () => {})).resolves.toBe(
      'invalidPack',
    );
  }
});

test('aggregates measured file bytes and fences late, regressing and invalid samples', async () => {
  const twoFiles = {
    ...pack,
    files: [
      pack.files[0],
      {
        ...pack.files[0],
        name: 'second.bin',
        url: `https://models.example/resolve/${revision}/second.bin`,
      },
    ],
  };
  const testPack = fixture(twoFiles);
  let previous: ((bytes: number) => void) | undefined;
  testPack.runtime.download.mockImplementation(async input => {
    previous?.(128); // Late callback from the previous transfer must be ignored.
    input.onProgress?.(64);
    input.onProgress?.(32);
    input.onProgress?.(129);
    input.onProgress?.(NaN);
    previous = input.onProgress;
  });
  const progress = jest.fn();
  const states: string[] = [];
  await expect(
    testPack.install(
      { ...selection, confirmedBytes: 256 },
      state => states.push(state),
      undefined,
      progress,
    ),
  ).resolves.toBe('ready');
  expect(progress.mock.calls.map(([value]) => value.completed)).toEqual([
    0, 64, 128, 192, 256,
  ]);
  expect(
    progress.mock.calls.every(
      ([value]) => value.total === 256 && value.unit === 'bytes',
    ),
  ).toBe(true);
  const count = progress.mock.calls.length;
  previous?.(128);
  expect(progress).toHaveBeenCalledTimes(count);
  expect(states).toEqual(['downloading', 'verifying', 'installing']);
});
