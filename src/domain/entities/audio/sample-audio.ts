import type { ResultState } from '@/core/result-state';
import type { AiFailureCode } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';

export const sampleAudioModel = 'gemini-3.8-flash-lite-tts';
export const sampleAudioPrompt = 'speech-1';
export const sampleAudioVoices = ['Kore', 'Puck', 'Aoede'] as const;
export type SampleAudioVoice = (typeof sampleAudioVoices)[number];
export type SampleAudioProvider = 'gemini' | 'kitten';
export const sampleAudioDefaultVoice = sampleAudioVoices[0];
export const sampleAudioMaxBytes = 3 * 1024 * 1024;
export const sampleAudioVoicePreviewText = 'A little practice goes a long way.';

export type SampleAudioSource = ReaderLocation & {
  text: string;
  /** Whole-article audio starts at segmentId. A long sentence can span several parts. */
  article?: { lastSegmentId: string; partIndex?: number };
};
export type SampleAudioAsset = {
  fileId: string;
  checksum: string;
  byteLength: number;
  durationMs: number;
};
export type AudioFailure =
  | {
      code:
        | 'missing'
        | 'storage'
        | 'stale'
        | 'unavailable'
        | 'offlineModelMissing'
        | 'offlineModelInvalid'
        | 'offlineDownloadFailed'
        | 'offlineStorageFull'
        | 'offlineBusy'
        | 'offlineInvalidText'
        | 'invalidAudio'
        | 'trialBoundaries'
        | 'cancelled';
    }
  | { code: 'ai'; reason: AiFailureCode };
export type AudioResult<T> = ResultState<T, AudioFailure>;

export type PlayerSnapshot = {
  durationMs: number;
  positionMs: number;
  playing: boolean;
  speed: number;
  looping: boolean;
};
export type PlayerCommand =
  | 'play'
  | 'pause'
  | 'seek'
  | 'speed'
  | 'loop'
  | 'snapshot';

export function audioFailure(code: Exclude<AudioFailure['code'], 'ai'>) {
  return { kind: 'left', error: { code } } as const;
}
