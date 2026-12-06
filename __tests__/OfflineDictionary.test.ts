import { dictionaryFixtureSchema } from '@/data/repositories/dictionary/fixture-schema';
import { validateDictionaryPack } from '@/data/repositories/dictionary/validate-pack';
import { createDictionaryLookup } from '@/data/repositories/dictionary/dictionary-lookup';
import { createDictionaryInstaller } from '@/domain/use-cases/dictionary/install';
import type {
  DictionaryDescriptor,
  DictionaryInstallerPort,
} from '@/domain/use-cases/dictionary/install';
import fixture from '../app-docs/fixtures/dictionary-en-vi.json';
import { openTestDatabase } from '../test-utils/open-test-database';

async function pack() {
  const connection = openTestDatabase();
  for (const sql of dictionaryFixtureSchema)
    await connection.database.execute(sql);
  for (const entry of fixture.entries) {
    await connection.database.execute(
      'INSERT INTO dictionary_entries VALUES (?)',
      [entry.id],
    );
    for (const form of entry.forms)
      await connection.database.execute(
        'INSERT INTO dictionary_forms VALUES (?, ?)',
        [form, entry.id],
      );
    for (const sense of entry.senses)
      await connection.database.execute(
        'INSERT INTO dictionary_senses VALUES (?, ?, ?, NULL, NULL, NULL)',
        [sense.id, entry.id, sense.meaning],
      );
  }
  return connection;
}

test('T18 verifies the real SQLite fixture and resolves aliases, phrases and multiple senses in input order', async () => {
  const db = await pack();
  try {
    await validateDictionaryPack(db.database, 3);
    let queries = 0;
    const dictionary = createDictionaryLookup(
      {
        execute: (sql, params) => {
          queries++;
          return db.database.execute(sql, params);
        },
      },
      fixture.source,
    );
    const result = await dictionary.batchLookup([
      ' HABITS ',
      'missing',
      'clear my mind',
      'light',
      'habits',
    ]);
    expect(result[0]).toMatchObject({
      kind: 'match',
      senses: [{ id: 'habit-1', meaning: 'thói quen' }],
    });
    expect(result[1]).toEqual({ kind: 'missing' });
    expect(result[2]).toMatchObject({
      kind: 'match',
      senses: [{ id: 'clear-mind-1' }],
    });
    expect(result[3].kind === 'match' && result[3].senses).toHaveLength(2);
    expect(result[4]).toEqual(result[0]);
    expect(queries).toBe(1);
    await dictionary.lookup('habits');
    expect(queries).toBe(1);
    const controller = new AbortController();
    controller.abort();
    expect(await dictionary.lookup('habit', controller.signal)).toEqual({
      kind: 'unavailable',
    });
    await expect(
      db.database.execute("INSERT INTO dictionary_entries VALUES ('blocked')"),
    ).rejects.toThrow();
  } finally {
    db.close();
  }
});

test('T18 rejects a wrong pack marker and unexpected schema objects before lookup', async () => {
  const marker = await pack();
  const schema = await pack();
  try {
    await marker.database.execute('PRAGMA application_id = 0');
    await expect(validateDictionaryPack(marker.database, 3)).rejects.toThrow(
      'Unsupported dictionary format',
    );
    await schema.database.execute(
      'CREATE VIEW unexpected AS SELECT * FROM dictionary_entries',
    );
    await expect(validateDictionaryPack(schema.database, 3)).rejects.toThrow(
      'Unsupported dictionary schema',
    );
  } finally {
    marker.close();
    schema.close();
  }
});

const descriptor: DictionaryDescriptor = {
  id: 'qa-en-vi',
  version: '1',
  schemaVersion: 1,
  targetLanguage: 'en',
  explanationLanguage: 'vi',
  url: 'https://dictionary.invalid/qa.sqlite',
  sha256: 'a'.repeat(64),
  downloadBytes: 1024,
  installedBytes: 1024,
  entryCount: 3,
  source: fixture.source,
  sourceVersion: 'fixture-1',
  license: 'Project-owned fixture',
  attribution: fixture.source,
};
function installerFixture() {
  const state = { installed: 'old', discarded: [] as string[], downloads: 0 };
  const port: DictionaryInstallerPort = {
    freeBytes: async () => 4096,
    download: async () => {
      state.downloads++;
      return 'staging';
    },
    size: async () => 1024,
    hash: async () => descriptor.sha256,
    verify: async () => true,
    promote: async () => {
      state.installed = 'new';
    },
    discard: async path => {
      state.discarded.push(path);
    },
  };
  return { state, port };
}

test('T18 rejects invalid hashes, honors cancellation, and preserves the old pack on verification failure', async () => {
  const { state, port } = installerFixture();
  port.hash = async () => 'b'.repeat(64);
  const installer = createDictionaryInstaller(port, [descriptor]);
  const controller = new AbortController();
  expect(
    await installer.install(descriptor.id, () => {}, controller.signal),
  ).toEqual({ kind: 'invalid' });
  expect(state.installed).toBe('old');
  expect(state.discarded).toEqual(['staging']);
  controller.abort();
  expect(
    await installer.install(descriptor.id, () => {}, controller.signal),
  ).toEqual({ kind: 'canceled' });
  expect(state.downloads).toBe(1);
});

test('T18 reports phases only as operations start and refuses no-space or unsupported descriptors before download', async () => {
  const { state, port } = installerFixture();
  const controller = new AbortController();
  const phases: string[] = [];
  const installer = createDictionaryInstaller(port, [descriptor]);
  expect(
    await installer.install(
      descriptor.id,
      () => {},
      controller.signal,
      phase => phases.push(phase),
    ),
  ).toEqual({ kind: 'ready' });
  expect(phases).toEqual(['downloading', 'verifying', 'installing']);
  expect(state.installed).toBe('new');
  port.freeBytes = async () => 0;
  expect(
    await installer.install(descriptor.id, () => {}, controller.signal),
  ).toEqual({ kind: 'noSpace' });
  expect(state.downloads).toBe(1);
  const invalid = createDictionaryInstaller(port, [
    { ...descriptor, url: 'http://dictionary.invalid/qa.sqlite' },
  ]);
  expect(
    await invalid.install(descriptor.id, () => {}, controller.signal),
  ).toEqual({ kind: 'unavailable' });
  expect(state.downloads).toBe(1);
});

const gzipDescriptor: DictionaryDescriptor = {
  ...descriptor,
  compression: 'gzip',
  downloadSha256: 'b'.repeat(64),
  installedBytes: 2048,
  url: 'https://github.com/GStudy/qa/releases/download/dictionary-en-vi-v1/dictionary-en-vi-v1.sqlite.gz',
};
function gzipInstallerFixture() {
  const fixture = installerFixture();
  fixture.port.size = async path => (path === 'staging' ? 1024 : 2048);
  fixture.port.hash = async path =>
    path === 'staging' ? gzipDescriptor.downloadSha256! : gzipDescriptor.sha256;
  fixture.port.extract = jest.fn(async () => 'extracted');
  return fixture;
}

test('T18 verifies gzip bytes/hash before bounded extraction and SQLite hash/schema before promotion', async () => {
  const { port, state } = gzipInstallerFixture();
  const verify = jest.spyOn(port, 'verify');
  const signal = new AbortController().signal;
  expect(
    await createDictionaryInstaller(port, [gzipDescriptor]).install(
      descriptor.id,
      () => {},
      signal,
    ),
  ).toEqual({ kind: 'ready' });
  expect(port.extract).toHaveBeenCalledWith('staging', 2048, signal);
  expect(verify).toHaveBeenCalledWith('extracted', gzipDescriptor);
  expect(state.installed).toBe('new');
  expect(state.discarded).toEqual(['staging']);
});

test.each([
  'compressedHash',
  'compressedSize',
  'installedHash',
  'gzipCorrupt',
  'outputCap',
])(
  'T18 keeps the old pack and cleans both stages on %s failure',
  async failure => {
    const { port, state } = gzipInstallerFixture();
    if (failure === 'compressedHash') port.hash = async () => 'c'.repeat(64);
    if (failure === 'compressedSize') port.size = async () => 999;
    if (failure === 'installedHash')
      port.hash = async path =>
        path === 'staging' ? gzipDescriptor.downloadSha256! : 'c'.repeat(64);
    if (failure === 'gzipCorrupt' || failure === 'outputCap')
      port.extract = async () => {
        throw Error('Invalid gzip');
      };
    expect(
      await createDictionaryInstaller(port, [gzipDescriptor]).install(
        descriptor.id,
        () => {},
        new AbortController().signal,
      ),
    ).toEqual({ kind: 'invalid' });
    expect(state.installed).toBe('old');
    expect(state.discarded).toContain('staging');
    if (failure === 'installedHash')
      expect(state.discarded).toContain('extracted');
  },
);

test('T18 cancellation during extraction and failed registry commit never replace the old pack', async () => {
  const { port, state } = gzipInstallerFixture();
  const controller = new AbortController();
  port.extract = async () => {
    controller.abort();
    return 'extracted';
  };
  expect(
    await createDictionaryInstaller(port, [gzipDescriptor]).install(
      descriptor.id,
      () => {},
      controller.signal,
    ),
  ).toEqual({ kind: 'canceled' });
  expect(state.installed).toBe('old');
  expect(state.discarded).toEqual(['extracted', 'staging']);
  port.extract = async () => 'extracted';
  port.promote = async () => {
    throw Error('Registry commit failed');
  };
  expect(
    await createDictionaryInstaller(port, [gzipDescriptor]).install(
      descriptor.id,
      () => {},
      new AbortController().signal,
    ),
  ).toEqual({ kind: 'error' });
  expect(state.installed).toBe('old');
});

test.each([
  { ...gzipDescriptor, enabled: false },
  { ...gzipDescriptor, downloadSha256: undefined },
  {
    ...gzipDescriptor,
    url: 'https://github.com/GStudy/qa/releases/latest/download/dictionary.sqlite.gz',
  },
  {
    ...gzipDescriptor,
    url: 'https://github.com:8443/GStudy/qa/releases/download/v1/dictionary.sqlite.gz',
  },
  { ...gzipDescriptor, url: 'https://evil.example/pack.sqlite.gz' },
  { ...gzipDescriptor, installedBytes: 51 * 1024 * 1024 },
])(
  'T18 refuses disabled/incomplete/unpinned gzip descriptors before IO',
  async invalid => {
    const { port, state } = gzipInstallerFixture();
    expect(
      await createDictionaryInstaller(port, [invalid]).install(
        descriptor.id,
        () => {},
        new AbortController().signal,
      ),
    ).toEqual({ kind: 'unavailable' });
    expect(state.downloads).toBe(0);
  },
);
