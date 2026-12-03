import type { SampleAudioSource } from '@/domain/entities/audio/sample-audio';
import { encodeWavPcm, readWavPcm } from './wav';

// This spike uses the existing unary response and timeout limits.
export const geminiTrialMaxCharacters = 480;
export const geminiTrialMaxSentences = 8;
const frameBytes = 2;
const windowFrames = 480; // 20 ms at 24 kHz
const minPauseFrames = 14_400; // 600 ms
const minVoiceFrames = 4_800; // 200 ms of nonquiet audio per proposed clip
const quietPeak = 256;

/** Inserts documented Gemini pause hints only for a bounded, explicitly authorized trial. */
export function geminiTrialText(sources: readonly SampleAudioSource[]) {
  if (sources.length < 2 || sources.length > geminiTrialMaxSentences)
    return null;
  const sentences = sources.map(source => source.text.trim());
  if (
    sentences.some(text => !text || /[<>]/u.test(text)) ||
    sentences.join('\n').length > geminiTrialMaxCharacters
  )
    return null;
  return sentences.join('\n<long pause>\n');
}

/**
 * Proposes WAV cuts at long interior pauses. Count and speech guards catch obvious
 * mismatches, but silence alone cannot prove transcript alignment.
 */
export function splitGeminiTrialWav(
  bytes: Uint8Array,
  expectedSentences: number,
) {
  const pcm = readWavPcm(bytes);
  if (
    !pcm ||
    expectedSentences < 2 ||
    expectedSentences > geminiTrialMaxSentences
  )
    return null;

  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const frameCount = pcm.length / frameBytes;
  const cuts = [0];
  let quietStart: number | null = null;
  let voiced = 0;
  for (let start = 0; start < frameCount; start += windowFrames) {
    const end = Math.min(frameCount, start + windowFrames);
    let peak = 0;
    for (let frame = start; frame < end; frame++) {
      peak = Math.max(peak, Math.abs(view.getInt16(frame * frameBytes, true)));
    }
    if (peak <= quietPeak) {
      quietStart ??= start;
      continue;
    }
    if (
      quietStart !== null &&
      voiced > 0 &&
      start - quietStart >= minPauseFrames
    ) {
      if (voiced < minVoiceFrames || cuts.length >= expectedSentences)
        return null;
      cuts.push(Math.floor((quietStart + start) / 2));
      voiced = 0;
    }
    quietStart = null;
    voiced += end - start;
  }
  if (cuts.length !== expectedSentences || voiced < minVoiceFrames) return null;
  cuts.push(frameCount);
  return cuts
    .slice(0, -1)
    .map((start, index) =>
      encodeWavPcm(
        pcm.subarray(start * frameBytes, cuts[index + 1] * frameBytes),
      ),
    );
}
