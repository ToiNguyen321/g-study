import { initialSelection, projectCatalog } from '../catalog';
import { planDownloads } from '../planner';
import { learningPackFixture } from '../../../../test-utils/learning-pack-fixture';
import { metadataFixture } from '../../../../test-utils/remote-update-fixtures';
import { parseRemoteCatalog } from '../contract';
const empty = {
  schemaVersion: 1 as const,
  catalogVersion: 'empty',
  lessons: [],
  decks: [],
};
const scope = { ownerId: 'test-owner', languageProfileId: 'test-profile' };

test('a confirmed empty level stays selected; unknown suggestions never change the learner level', () => {
  const f = learningPackFixture(),
    entries = projectCatalog(empty, f.catalog, [], []);
  expect(initialSelection(entries, 'B1').levels).toEqual(['B1']);
  expect(
    planDownloads(
      f.manifest,
      entries,
      initialSelection(entries, 'B1'),
      scope,
      false,
    ).items,
  ).toEqual([]);
  expect(initialSelection(entries, null).levels).toEqual(['A1']);
  expect(
    initialSelection([...entries, { ...entries[0], level: 'A2' }], null).levels,
  ).toEqual(['A2']);
});
test('chooses a smaller exact pack, uses a queue for topics/unsupported extraction, and excludes installed versions', () => {
  const f = learningPackFixture(),
    selection = {
      levels: ['C1' as const],
      kinds: ['lesson' as const, 'deck' as const],
      topics: [],
    };
  const entries = projectCatalog(empty, f.catalog, [], []);
  const pack = planDownloads(f.manifest, entries, selection, scope, true);
  expect(pack.transfers.map(t => t.kind)).toEqual(['pack']);
  expect(pack.networkBytes).toBe(f.pack.byteLength);
  expect(pack.entries).toBe(20);
  expect(
    planDownloads(f.manifest, entries, selection, scope, false).transfers.map(
      t => t.kind,
    ),
  ).toEqual(['item', 'item']);
  const topic = planDownloads(
    f.manifest,
    entries,
    { ...selection, topics: [entries[0].topicIds[0]] },
    scope,
    true,
  );
  expect(topic.transfers.every(t => t.kind === 'item')).toBe(true);
  const installed = projectCatalog(empty, f.catalog, f.catalog.items, []);
  expect(
    planDownloads(f.manifest, installed, selection, scope, true).networkBytes,
  ).toBe(0);
  expect(pack.scope).not.toBe(scope);
});
test('projects 1,500 descriptors without requiring any payload to search or select a level', () => {
  const f = metadataFixture(1, 1500),
    remote = parseRemoteCatalog(f.catalogRaw, f.manifest);
  const entries = projectCatalog(empty, remote, [], []);
  expect(entries).toHaveLength(1500);
  expect(entries.every(i => i.status === 'missing')).toBe(true);
  const plan = planDownloads(
    f.manifest,
    entries,
    { levels: ['C1'], kinds: ['lesson'], topics: [] },
    scope,
    false,
  );
  expect(plan.items).toHaveLength(1500);
  expect(plan.networkBytes).toBe(
    remote.items.reduce((n, i) => n + i.download.byteLength, 0),
  );
});
