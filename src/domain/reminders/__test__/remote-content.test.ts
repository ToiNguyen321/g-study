import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { bundledReminderHash } from '../catalog-hash';
import bundled from '@/assets/study-reminders/reminder-content.vi.json';
import {
  createReminderContentUpdates,
  parseReminderContent,
} from '../remote-content';
import { reminderCatalogChanges } from '../catalog-state';
import { encodeUtf8, sha256Hex } from '@/domain/use-cases/backup/sha256';
import {
  parseReminderDescriptor,
  parseManifest,
} from '@/domain/remote-updates/contract';
import manifest from '../../../../test-utils/fixtures/remote-updates/manifest.json';
import type { ReminderContentCache } from '../remote-content';
function pack(version = '1.2.0', change?: (catalog: typeof bundled) => void) {
  const catalog: typeof bundled = JSON.parse(JSON.stringify(bundled));
  catalog.catalogVersion = version;
  change?.(catalog);
  const raw = JSON.stringify(catalog);
  const descriptor = {
    schemaVersion: 1 as const,
    catalogVersion: version,
    locale: 'vi-VN' as const,
    path: `study-reminders/vi/v${version}.json`,
    byteLength: encodeUtf8(raw).length,
    sha256: sha256Hex(encodeUtf8(raw)),
    templateCount: catalog.templates.length,
  };
  return { raw, descriptor };
}
afterEach(() => reminderCatalogChanges.activate(bundled));
it('keeps old manifests compatible, parses optional metadata and rejects foreign/traversal paths without breaking app policy', () => {
  expect(
    parseManifest(JSON.stringify(manifest)).studyReminders,
  ).toBeUndefined();
  const next = { ...manifest, studyReminders: pack().descriptor };
  expect(parseManifest(JSON.stringify(next)).studyReminders).toEqual(
    pack().descriptor,
  );
  for (const path of [
    'https://evil.example/a.json',
    '../a.json',
    'study-reminders/vi/%2e%2e/a.json',
  ])
    expect(
      parseReminderDescriptor({ ...pack().descriptor, path }),
    ).toBeUndefined();
  expect(
    parseManifest(JSON.stringify({ ...next, studyReminders: { bad: true } }))
      .app,
  ).toEqual(parseManifest(JSON.stringify(manifest)).app);
});
it.each([
  'sha256',
  'byteLength',
  'templateCount',
  'locale',
  'schemaVersion',
] as const)('rejects invalid %s before activation', key => {
  const p = pack();
  const descriptor = {
    ...p.descriptor,
    [key]: key === 'sha256' ? '0'.repeat(64) : key === 'locale' ? 'en' : 0,
  };
  expect(() =>
    parseReminderContent(p.raw, descriptor as typeof p.descriptor),
  ).toThrow();
});
it('permits reviewed copy changes while rejecting policy, added IDs, route and placeholder changes', () => {
  const valid = pack('1.2.0', c => {
    c.templates[0].title = 'Câu mới đã được duyệt';
  });
  expect(
    parseReminderContent(valid.raw, valid.descriptor).templates[0].title,
  ).toBe('Câu mới đã được duyệt');
  for (const mutate of [
    (c: typeof bundled) => {
      c.templates[0].priority++;
    },
    (c: typeof bundled) => {
      c.templates[0].requires = [];
    },
    (c: typeof bundled) => {
      c.templates[0].id = 'new-id';
    },
    (c: typeof bundled) => {
      c.templates[0].routeKey = 'today';
    },
    (c: typeof bundled) => {
      c.templates[0].body = '{dueCount}';
    },
    (c: typeof bundled) => {
      c.activityPhrases.speaking.route = 'translation';
    },
  ]) {
    const p = pack('1.2.0', mutate);
    expect(() => parseReminderContent(p.raw, p.descriptor)).toThrow();
  }
});
it('hydrates atomic cache, downloads only newer content, avoids revision-only downloads and rejects same-version hash conflicts', async () => {
  let saved: ReminderContentCache | null = null;
  const write = jest.fn(async (cache: ReminderContentCache) => {
    saved = cache;
  });
  const p = pack(),
    fetch = jest.fn(async () => p.raw);
  const updates = createReminderContentUpdates(
    { read: async () => saved, write },
    fetch,
  );
  await updates.refresh(undefined);
  expect(fetch).not.toHaveBeenCalled();
  await updates.refresh(p.descriptor);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledTimes(1);
  await updates.refresh(p.descriptor);
  await updates.refresh(pack('1.1.0').descriptor);
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(
    updates.refresh({ ...p.descriptor, sha256: 'a'.repeat(64) }),
  ).rejects.toThrow('conflict');
  reminderCatalogChanges.activate(bundled);
  const restarted = createReminderContentUpdates(
    { read: async () => saved, write },
    fetch,
  );
  await restarted.hydrate();
  expect(reminderCatalogChanges.current().catalogVersion).toBe('1.2.0');
});
it('retains bundled/last-known-good through corrupt cache, interrupted download, offline and invalidation', async () => {
  const store = {
    read: async () => ({ ...pack(), raw: '{}' }),
    write: jest.fn(async () => {}),
  };
  const offline = createReminderContentUpdates(store, async () => {
    throw new Error('offline');
  });
  await offline.hydrate();
  expect(reminderCatalogChanges.current()).toBe(bundled);
  await expect(offline.refresh(pack().descriptor)).rejects.toThrow('offline');
  let resolve!: (raw: string) => void;
  const p = pack(),
    canceled = createReminderContentUpdates(
      { read: async () => null, write: store.write },
      () =>
        new Promise(r => {
          resolve = r;
        }),
    );
  const flight = canceled.refresh(p.descriptor);
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  canceled.invalidate();
  resolve(p.raw);
  await flight;
  expect(store.write).not.toHaveBeenCalled();
  expect(reminderCatalogChanges.current()).toBe(bundled);
});

it('pins the exact supplied bundled catalog bytes and preserves all 32 reviewed templates', () => {
  const raw = readFileSync(
    resolve(
      __dirname,
      '../../../assets/study-reminders/reminder-content.vi.json',
    ),
    'utf8',
  );
  expect(sha256Hex(encodeUtf8(raw))).toBe(bundledReminderHash);
  expect(JSON.parse(raw)).toEqual(bundled);
  expect(bundled.templates).toHaveLength(32);
});
