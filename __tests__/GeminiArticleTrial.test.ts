import {
  geminiTrialText,
  splitGeminiTrialWav,
} from '@/domain/use-cases/audio/gemini-article-trial';
import { readWavPcm, wavDuration } from '@/domain/use-cases/audio/wav';

import { wavWithPauses } from '../test-utils/wav-fixture';

test('splits the same PCM frames into independent valid WAV files', () => {
  const wav = wavWithPauses(3);
  const clips = splitGeminiTrialWav(wav, 3);
  expect(clips?.map(wavDuration)).toEqual([900, 1300, 900]);
  expect(
    Buffer.concat(clips!.map(clip => Buffer.from(readWavPcm(clip)!))),
  ).toEqual(Buffer.from(readWavPcm(wav)!));
});

test('rejects missing or surplus pause boundaries instead of assigning guessed clips', () => {
  expect(splitGeminiTrialWav(wavWithPauses(3, 100), 3)).toBeNull();
  expect(splitGeminiTrialWav(wavWithPauses(4), 3)).toBeNull();
  expect(splitGeminiTrialWav(wavWithPauses(2), 3)).toBeNull();
});

test('adds pause hints only to eligible text without existing angle tags', () => {
  const sources = ['Welcome home.', 'Please sit down.'].map((text, index) => ({
    materialId: 'material',
    contentVersion: 1,
    segmentId: String(index),
    text,
  }));
  expect(geminiTrialText(sources)).toBe(
    'Welcome home.\n<long pause>\nPlease sit down.',
  );
  expect(geminiTrialText(sources.slice(0, 1))).toBeNull();
  expect(
    geminiTrialText([...sources, { ...sources[0], text: '<short pause>' }]),
  ).toBeNull();
});
