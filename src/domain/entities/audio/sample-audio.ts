import type { ResultState } from '@/core/result-state';
import type { AiFailureCode } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';

export const sampleAudioModel = 'gemini-3.8-flash-lite-tts';
export const sampleAudioPrompt = 'speech-1';
export const sampleAudioVoices = ['Kore', 'Puck', 'Aoede'] as const;
export type SampleAudioVoice = (typeof sampleAudioVoices)[number];
export const sampleAudioDefaultVoice = sampleAudioVoices[0];
export const sampleAudioMaxBytes = 3 * 1024 * 1024;

export type SampleAudioSource = ReaderLocation & { text: string };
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
        | 'invalidAudio'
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
