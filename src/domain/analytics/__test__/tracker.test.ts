import { createStudyTracker } from '../tracker';
import { studyStreak } from '../analytics';
import type { StudySegment } from '../analytics';

function fixture() {
  let tick = 0;
  let wall = Date.parse('2026-12-07T10:00:00Z');
  let sequence = 0;
  const rows = new Map<string, StudySegment>();
  const save = jest.fn(async (s: StudySegment) => {
    rows.set(s.id, s);
  });
  const tracker = createStudyTracker(save, {
    monotonic: () => tick,
    wall: () => new Date(wall),
    id: () => String(++sequence),
  });
  tracker.setScope({ ownerId: 'owner', languageProfileId: 'profile' });
  return {
    tracker,
    rows,
    save,
    advance: (ms: number) => {
      tick += ms;
      wall += ms;
    },
    changeWall: (ms: number) => {
      wall += ms;
    },
    total: () => [...rows.values()].reduce((n, s) => n + s.activeDurationMs, 0),
  };
}
test('only interaction starts time, caps reader idle at 120 seconds and flush is idempotent', async () => {
  const f = fixture();
  f.advance(30_000);
  await f.tracker.flush();
  expect(f.total()).toBe(0);
  f.tracker.touch('reader', 'reading');
  f.advance(180_000);
  await f.tracker.flush();
  expect(f.total()).toBe(120_000);
  await f.tracker.flush();
  expect(f.total()).toBe(120_000);
});
test('exercise audio owns time over reader without double counting; background needs a new signal', async () => {
  const f = fixture();
  f.tracker.touch('reader', 'reading');
  f.advance(10_000);
  f.tracker.touch('audio', 'listening', null, true);
  f.advance(10_000);
  f.tracker.touch('exercise', 'dictation');
  f.advance(10_000);
  f.tracker.foreground(false);
  f.advance(90_000);
  f.tracker.foreground(true);
  f.advance(10_000);
  await f.tracker.flush();
  expect(f.total()).toBe(30_000);
  expect([...f.rows.values()].map(s => s.activity)).toEqual([
    'reading',
    'listening',
    'dictation',
  ]);
});
test('clock changes discard unverified intervals; scope switch keeps previously verified ownership', async () => {
  const f = fixture();
  f.tracker.touch('reader', 'reading');
  f.advance(10_000);
  await f.tracker.flush();
  f.changeWall(-3600_000);
  f.advance(10_000);
  f.tracker.checkpoint();
  f.tracker.setScope({ ownerId: 'other', languageProfileId: 'other' });
  await f.tracker.flush();
  expect(f.total()).toBe(10_000);
  expect([...f.rows.values()][0].ownerId).toBe('owner');
});
test('storage failure retains a cumulative checkpoint and bounded retry recovers it', async () => {
  const f = fixture();
  f.save.mockRejectedValueOnce(new Error('disk'));
  f.tracker.touch('reader', 'reading');
  f.advance(10_000);
  await f.tracker.flush();
  expect(f.total()).toBe(10_000);
  expect(f.tracker.hasStorageError()).toBe(false);
});
test('streak keeps yesterday until a complete day is missed and uses 59/60-second threshold', () => {
  const days = [
    { day: '2026-12-05', durationMs: 60000, events: 0, fullTracking: true },
    { day: '2026-12-06', durationMs: 0, events: 1, fullTracking: true },
    { day: '2026-12-07', durationMs: 59000, events: 0, fullTracking: true },
  ];
  expect(studyStreak(days, new Date(2026, 11, 7))).toEqual({
    current: 2,
    longest: 2,
  });
  expect(studyStreak(days, new Date(2026, 11, 8))).toEqual({
    current: 0,
    longest: 2,
  });
});

test('frequent reading interactions update idle state without writing per interaction', async () => {
  const f = fixture();
  f.tracker.touch('reader', 'reading');
  for (let i = 0; i < 100; i++) {
    f.advance(100);
    f.tracker.touch('reader', 'reading');
  }
  expect(f.save).not.toHaveBeenCalled();
  await f.tracker.flush();
  expect(f.total()).toBe(10000);
});

test('suspend drains before restore and requires an explicitly activated scope afterwards', async () => {
  const f = fixture();
  f.tracker.touch('reader', 'reading');
  f.advance(10000);
  await f.tracker.suspend();
  f.advance(10000);
  f.tracker.touch('reader', 'reading');
  await f.tracker.flush();
  expect(f.total()).toBe(10000);
});
