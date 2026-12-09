import { openTestDatabase } from '../../../../../test-utils/open-test-database';
import { learningPackFixture } from '../../../../../test-utils/learning-pack-fixture';
import { migrateLocalDatabase } from '@/data/datasources/local/sqlite/migrate';
import { createSqliteLocalProfileRepository } from '@/data/repositories/local-profile/sqlite-local-profile-repository';
import { createRemoteItems } from '../items';
import { createBatchRepository } from '../batch';
import { createLearningBatch } from '@/domain/remote-updates/batch';
import { projectCatalog } from '@/domain/remote-updates/catalog';
import { planDownloads } from '@/domain/remote-updates/planner';
import type { LearningPackSource } from '@/domain/remote-updates/pack';
import type { MaterialScope } from '@/domain/entities/material/material';
import type { RemoteTransport } from '@/domain/remote-updates/checker';
const now = () => new Date('2026-12-09T12:00:00Z');
const f = learningPackFixture();
const empty = {
  schemaVersion: 1 as const,
  catalogVersion: 'empty',
  lessons: [],
  decks: [],
};
let db: ReturnType<typeof openTestDatabase>, scope: MaterialScope;
beforeEach(async () => {
  db = openTestDatabase();
  await migrateLocalDatabase(db.database);
  const w = await createSqliteLocalProfileRepository(
    db.database,
    now,
  ).initialize();
  if (w.kind === 'left') throw w.error;
  scope = {
    ownerId: w.value.profile.id,
    languageProfileId: w.value.languageProfile.id,
  };
});
afterEach(() => db.close());
const plan = (canPack: boolean) =>
  planDownloads(
    f.manifest,
    projectCatalog(empty, f.catalog, [], []),
    { levels: ['C1'], kinds: ['lesson', 'deck'], topics: [] },
    scope,
    canPack,
  );
const fetcher = () =>
  jest.fn<ReturnType<RemoteTransport>, Parameters<RemoteTransport>>(
    async url => f.records.find(i => url.includes(i.id))!.raw,
  );

test.each(['valid', 'hashLast', 'missing', 'duplicate', 'foreign'])(
  'validates the entire %s pack before publishing any official item',
  async kind => {
    const close = jest.fn(async () => {}),
      network = fetcher();
    const source: LearningPackSource = async (_pack, _signal, progress) => {
      progress(f.pack.byteLength);
      return {
        close,
        records: (async function* () {
          yield f.records[0];
          if (kind === 'missing') return;
          yield kind === 'duplicate'
            ? f.records[0]
            : kind === 'foreign'
            ? { ...f.records[1], id: 'unlisted' }
            : kind === 'hashLast'
            ? { ...f.records[1], raw: f.records[1].raw + ' ' }
            : f.records[1];
        })(),
      };
    };
    const items = createRemoteItems(
      db.database,
      network,
      now,
      async () => Infinity,
      source,
    );
    const batch = createLearningBatch(
      createBatchRepository(db.database),
      items,
      async () => Infinity,
      () => `job-${kind}`,
    );
    await batch.start(plan(true), f.manifest);
    expect(network).not.toHaveBeenCalled();
    expect(await items.registry()).toHaveLength(kind === 'valid' ? 2 : 0);
    expect(batch.getSnapshot().job?.state).toBe(
      kind === 'valid' ? 'ready' : 'partial',
    );
    expect(close).toHaveBeenCalledTimes(1);
    expect(
      (await db.database.execute('SELECT * FROM remote_pack_stage')).rows,
    ).toEqual([]);
    expect(
      (await db.database.execute('SELECT * FROM review_cards')).rows,
    ).toEqual([]);
  },
);

test('partial queue success survives restart; retry repairs only missing items and refuses another profile', async () => {
  const network = fetcher();
  network.mockRejectedValueOnce(new Error('offline'));
  const items = createRemoteItems(db.database, network, now),
    store = createBatchRepository(db.database);
  const batch = createLearningBatch(
    store,
    items,
    async () => Infinity,
    () => 'queue-job',
  );
  await batch.start(plan(false), f.manifest);
  expect(batch.getSnapshot().job?.state).toBe('partial');
  expect(await items.registry()).toHaveLength(1);
  const restarted = createLearningBatch(
    store,
    items,
    async () => Infinity,
    () => 'unused',
  );
  await restarted.hydrate();
  await expect(
    restarted.resume({ ...scope, languageProfileId: 'another-profile' }),
  ).rejects.toThrow('scopeChanged');
  await restarted.resume(scope);
  expect(network).toHaveBeenCalledTimes(3);
  expect(restarted.getSnapshot().job?.state).toBe('ready');
  expect(await items.registry()).toHaveLength(2);
});

test('pause stops new requests, cancel preserves completed items, and concurrent starts join no second batch', async () => {
  let release!: (value: string) => void, started!: () => void;
  const firstStarted = new Promise<void>(resolve => {
    started = resolve;
  });
  const network = fetcher();
  network.mockImplementationOnce(() => {
    started();
    return new Promise(resolve => {
      release = resolve;
    });
  });
  const items = createRemoteItems(db.database, network, now),
    batch = createLearningBatch(
      createBatchRepository(db.database),
      items,
      async () => Infinity,
      () => 'paused-job',
    );
  const running = batch.start(plan(false), f.manifest);
  await firstStarted;
  await expect(batch.start(plan(false), f.manifest)).rejects.toThrow('busy');
  const paused = batch.pause();
  release(f.records[0].raw);
  await Promise.all([running, paused]);
  expect(network).toHaveBeenCalledTimes(1);
  expect(batch.getSnapshot().job?.state).toBe('paused');
  expect(await items.registry()).toHaveLength(1);
  await batch.cancel();
  expect(batch.getSnapshot().job?.state).toBe('canceled');
  expect(await items.registry()).toHaveLength(1);
});

test('insufficient disk rejects a confirmed plan before any network or personal mutation', async () => {
  const network = fetcher(),
    items = createRemoteItems(db.database, network, now);
  const batch = createLearningBatch(
    createBatchRepository(db.database),
    items,
    async () => 0,
    () => 'no-space',
  );
  await expect(batch.start(plan(false), f.manifest)).rejects.toThrow('noSpace');
  expect(network).not.toHaveBeenCalled();
  expect(await items.registry()).toEqual([]);
});

test('DNS failure stops dispatch, persists a recoverable job and requires resume/cancel instead of a second start', async () => {
  const network = fetcher();
  network.mockRejectedValueOnce(
    Object.assign(new Error('offline'), { code: 'network' }),
  );
  const items = createRemoteItems(db.database, network, now),
    store = createBatchRepository(db.database);
  const batch = createLearningBatch(
    store,
    items,
    async () => Infinity,
    () => 'dns-job',
  );
  await batch.start(plan(false), f.manifest);
  expect(network).toHaveBeenCalledTimes(1);
  expect(batch.getSnapshot().job?.error).toBe('network');
  expect(batch.getSnapshot().job?.state).toBe('partial');
  await expect(batch.start(plan(false), f.manifest)).rejects.toThrow('busy');
  await batch.resume(scope);
  expect(network).toHaveBeenCalledTimes(3);
  expect(batch.getSnapshot().job?.state).toBe('ready');
});
