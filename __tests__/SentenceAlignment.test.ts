import {
  createSentenceAlignment,
  mapSentenceCues,
} from '@/domain/use-cases/audio/sentence-alignment';
import { planArticleSpeech } from '@/domain/use-cases/audio/chunk-text';
import type { AlignedWord } from '@/domain/use-cases/audio/sentence-alignment';

const document = {
  id: 'lesson',
  contentVersion: 1,
  segments: [
    { id: 'a', text: 'I read.' },
    { id: 'b', text: 'I read!' },
  ],
};
const words: AlignedWord[] = [
  { text: 'i', startMs: 100, endMs: 200 },
  { text: 'read', startMs: 200, endMs: 700 },
  { text: 'i', startMs: 1200, endMs: 1300 },
  { text: 'read', startMs: 1300, endMs: 2000 },
];
const asset = {
  fileId: 'file',
  checksum: 'a'.repeat(64),
  byteLength: 1200,
  durationMs: 2200,
};
const source = planArticleSpeech(document)[0].source;
const progress = {
  source,
  index: 0,
  total: 1,
  preparing: false,
  positionMs: 0,
};
const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

test('word repetitions map to their own sentence, preserving real silence gaps', () => {
  expect(mapSentenceCues(document.segments, words, 2200)).toEqual([
    { segmentId: 'a', startMs: 100, endMs: 700 },
    { segmentId: 'b', startMs: 1200, endMs: 2000 },
  ]);
});

test.each(
  [
    words.slice(0, 3),
    words.map((word, i) => (i === 1 ? { ...word, text: 'write' } : word)),
    words.map((word, i) => (i === 3 ? { ...word, startMs: NaN } : word)),
    words.map((word, i) => (i === 3 ? { ...word, startMs: 500 } : word)),
    words.map((word, i) => (i === 3 ? { ...word, endMs: 3000 } : word)),
  ].map(invalid => ({ invalid })),
)('rejects missing, reordered or invalid native words: %#', ({ invalid }) => {
  expect(mapSentenceCues(document.segments, invalid, 2200)).toBeNull();
});

test('prefix caching performs no inference; current item aligns once and supports backwards seek without modifying audio', async () => {
  const align = jest.fn(async () => words);
  const ready = jest.fn();
  const projection = createSentenceAlignment({
    segments: document.segments,
    align,
    signal: new AbortController().signal,
    isBackground: () => false,
    onReady: ready,
  });
  projection.remember(source, asset);
  expect(align).not.toHaveBeenCalled();
  expect(projection.project(progress)).toBe(progress);
  await flush();
  expect(
    projection.project({ ...progress, positionMs: 1200 }).playbackSegmentId,
  ).toBe('b');
  expect(
    projection.project({ ...progress, positionMs: 1100 }).playbackSegmentId,
  ).toBe('a');
  expect(projection.project({ ...progress, positionMs: 200 }).source).toBe(
    source,
  );
  expect(align).toHaveBeenCalledTimes(1);
  expect(align).toHaveBeenCalledWith(asset, document.segments);
  expect(ready).toHaveBeenCalledTimes(1);
});

test('defers inference in background and starts when current item returns to foreground', async () => {
  let background = true;
  const align = jest.fn(async () => words);
  const projection = createSentenceAlignment({
    segments: document.segments,
    align,
    signal: new AbortController().signal,
    isBackground: () => background,
    onReady: jest.fn(),
  });
  projection.remember(source, asset);
  projection.project(progress);
  expect(align).not.toHaveBeenCalled();
  background = false;
  projection.project(progress);
  await flush();
  expect(align).toHaveBeenCalledTimes(1);
});

test('aborted job ignores late native result and never notifies a subsequent session', async () => {
  let finish!: (result: AlignedWord[]) => void;
  const controller = new AbortController();
  const ready = jest.fn();
  const projection = createSentenceAlignment({
    segments: document.segments,
    align: () =>
      new Promise(resolve => {
        finish = resolve;
      }),
    signal: controller.signal,
    isBackground: () => false,
    onReady: ready,
  });
  projection.remember(source, asset);
  projection.project(progress);
  controller.abort();
  finish(words);
  await flush();
  expect(ready).not.toHaveBeenCalled();
  expect(
    projection.project({ ...progress, positionMs: 1500 }).playbackSegmentId,
  ).toBeUndefined();
});

test('unavailable/malformed alignment keeps paragraph playback and does not retry on every tick', async () => {
  const align = jest.fn(async () => []);
  const ready = jest.fn();
  const projection = createSentenceAlignment({
    segments: document.segments,
    align,
    signal: new AbortController().signal,
    isBackground: () => false,
    onReady: ready,
  });
  projection.remember(source, asset);
  projection.project(progress);
  await flush();
  expect(projection.project(progress)).toBe(progress);
  expect(ready).not.toHaveBeenCalled();
  expect(align).toHaveBeenCalledTimes(1);
});

test('sentence queue ranges retain every millisecond of the original WAV exactly once', async () => {
  const align = jest.fn(async () => words);
  const projection = createSentenceAlignment({
    segments: document.segments,
    align,
    signal: new AbortController().signal,
    isBackground: () => false,
    onReady: jest.fn(),
  });
  const clips = await projection.clips(source, asset);
  expect(clips).toEqual([
    {
      source: {
        materialId: 'lesson',
        contentVersion: 1,
        segmentId: 'a',
        text: 'I read.',
      },
      startMs: 0,
      endMs: 950,
    },
    {
      source: {
        materialId: 'lesson',
        contentVersion: 1,
        segmentId: 'b',
        text: 'I read!',
      },
      startMs: 950,
      endMs: 2200,
    },
  ]);
  expect(asset.durationMs).toBe(2200);
});

test('number and hyphen pronunciation tokens match separate native words', () => {
  const sentences = [
    { id: 'a', text: "I'm a 30-year-old man." },
    { id: 'b', text: 'I like K-pop.' },
  ];
  const tokens = [
    "i'm",
    'a',
    'thirty',
    'year',
    'old',
    'man',
    'i',
    'like',
    'k',
    'pop',
  ];
  expect(
    mapSentenceCues(
      sentences,
      tokens.map((text, i) => ({
        text,
        startMs: i * 100,
        endMs: (i + 1) * 100,
      })),
      1000,
    ),
  ).toEqual([
    { segmentId: 'a', startMs: 0, endMs: 600 },
    { segmentId: 'b', startMs: 600, endMs: 1000 },
  ]);
});
