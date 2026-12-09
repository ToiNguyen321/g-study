import seed from '@/data/repositories/daily-english/bundled.json';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import descriptor from '../../../../test-utils/fixtures/remote-updates/daily-descriptor.json';
import { parseManifest } from '@/domain/remote-updates/contract';
import { localDate, parseDailyPack, selectDaily } from '../content';
import type { DailySnapshot } from '../content';
const raw = fs.readFileSync(
  path.join(
    __dirname,
    '../../../../test-utils/fixtures/remote-updates/daily-content.json',
  ),
  'utf8',
);
const d = { ...descriptor, schemaVersion: 1 as const };
test('pins Assets generator bytes/hash/count and allows old manifests', () => {
  const pack = parseDailyPack(raw, d);
  expect(pack.items).toHaveLength(16);
  const legacy = JSON.parse(
    fs.readFileSync(
      path.join(
        __dirname,
        '../../../../test-utils/fixtures/remote-updates/manifest.json',
      ),
      'utf8',
    ),
  );
  expect(parseManifest(JSON.stringify(legacy)).dailyContent).toBeUndefined();
  expect(
    parseManifest(JSON.stringify({ ...legacy, dailyContent: d })).dailyContent,
  ).toEqual(d);
  expect(() =>
    parseManifest(
      JSON.stringify({
        ...legacy,
        dailyContent: { ...d, path: '../evil.json' },
      }),
    ),
  ).toThrow();
  for (const update of [
    p => {
      p.items.push(p.items[0]);
    },
    p => {
      p.items[0].displayDate = '2026-02-30';
    },
    p => {
      p.items[0].type = 'ad';
    },
    p => {
      p.items[0].text = 'x'.repeat(501);
    },
    p => {
      p.items[0].provenance.rightsStatus = 'pending';
    },
  ] as ((
    p: typeof seed & {
      items: ((typeof seed.items)[number] & { displayDate?: string })[];
    },
  ) => void)[]) {
    const packRaw = JSON.parse(raw);
    update(packRaw);
    expect(() => parseDailyPack(JSON.stringify(packRaw))).toThrow();
  }
  expect(() => parseDailyPack(raw + ' ', d)).toThrow();
});
test('prefers assignments then level, unknown/all fallback; no repeats until pool exhausted; date snapshot always wins', () => {
  const pack = parseDailyPack(raw);
  let history: DailySnapshot[] = [];
  for (let day = 10; day < 13; day++) {
    const item = selectDaily(pack, `2026-12-${day}`, 'A2', history)!;
    expect(item.level).toBe('A2');
    expect(history.some(i => i.id === item.id)).toBe(false);
    history.push(item);
  }
  expect(selectDaily(pack, '2026-12-13', 'A2', history)).not.toBeNull();
  const assigned = {
    ...pack.items[0],
    id: 'assignment',
    displayDate: '2026-12-14',
  };
  expect(
    selectDaily(
      { ...pack, items: [...pack.items, assigned] },
      '2026-12-14',
      'C1',
      history,
    )?.id,
  ).toBe('assignment');
  const saved = history[0];
  expect(
    selectDaily({ ...pack, items: [] }, saved.localDate, 'C1', history),
  ).toEqual(saved);
  expect(
    selectDaily({ ...pack, items: [] }, '2026-12-20', null, history),
  ).toBeNull();
  expect(
    selectDaily(
      { ...pack, items: [pack.items[0]] },
      '2026-12-20',
      'C1',
      history,
    )?.level,
  ).toBe('A1');
  expect(selectDaily(pack, '2026-12-20', null, history)).not.toBeNull();
});
test('calendar is local across UTC midnight, timezone offsets and returning to a previous day', () => {
  expect(localDate(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09');
  expect(localDate(new Date(2026, 11, 10, 0, 0))).toBe('2026-12-10');
  for (const [zone, expected] of [
    ['Asia/Ho_Chi_Minh', '2026-12-10'],
    ['America/Los_Angeles', '2026-12-09'],
  ]) {
    const actual = execFileSync(
      process.execPath,
      [
        '-e',
        `const localDate=${localDate.toString()};process.stdout.write(localDate(new Date('2026-12-09T18:00:00Z')));`,
      ],
      { env: { ...process.env, TZ: zone }, encoding: 'utf8' },
    );
    expect(actual).toBe(expected);
  }
});

test('compact rotation avoids repeats beyond the retained complete snapshots', () => {
  const pack = parseDailyPack(raw);
  const rotation = Object.fromEntries(
    pack.items.slice(0, -1).map(i => [i.id, '2025-01-01']),
  );
  expect(selectDaily(pack, '2026-12-09', null, [], rotation)?.id).toBe(
    pack.items.at(-1)?.id,
  );
});
