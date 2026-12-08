import {
  maxSpeechChunkLength,
  planArticleSpeech,
} from '@/domain/use-cases/audio/chunk-text';
import { wavDuration } from '@/domain/use-cases/audio/wav';
import { wavFixture } from '../test-utils/wav-fixture';
const audio = wavFixture();

test('chia câu dài thành các phần trong giới hạn mà giữ đúng câu nguồn', () => {
  const text = 'AB '.repeat(800).trimEnd() + '.';
  const chunks = planArticleSpeech({
    id: 'article',
    contentVersion: 1,
    segments: [
      { id: 'long', text },
      { id: 'short', text: 'Next.' },
    ],
  });
  const long = chunks.filter(({ source }) => source.segmentId === 'long');
  expect(long.length).toBeGreaterThan(1);
  expect(
    long.every(({ source }) => source.text.length <= maxSpeechChunkLength),
  ).toBe(true);
  expect(long.map(({ source }) => source.text).join('')).toBe(text);
  expect(long.map(({ source }) => source.article?.partIndex)).toEqual(
    long.map((_, index) => index),
  );
  expect(chunks.at(-1)?.source).toMatchObject({
    segmentId: 'short',
    text: 'Next.',
  });
});

test('WAV validator trả thời lượng khi khớp header và từ chối sai codec hoặc chunk cắt ngắn', () => {
  expect(wavDuration(audio)).toBe(1000);
  expect(wavDuration(audio.slice(0, 47))).toBeNull();
  const wrongRate = audio.slice();
  new DataView(wrongRate.buffer).setUint32(24, 16_000, true);
  expect(wavDuration(wrongRate)).toBeNull();
});
