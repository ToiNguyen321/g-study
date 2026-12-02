import type { ResultState } from '@/core/result-state';
import type { SampleAudioAsset } from '@/domain/entities/audio/sample-audio';

export const recordingLimitMs = 60_000;
export const recordingMaxBytes = 2 * 1024 * 1024;
export type RecordingAsset = SampleAudioAsset;
export type RecordingDraft = {
  asset: RecordingAsset;
  available: boolean;
  mode: 'listenRepeat' | 'readAloud';
};
export type RecordingState = { durationMs: number; finished: boolean };
export type RecordingError =
  | 'denied'
  | 'blocked'
  | 'unavailable'
  | 'storage'
  | 'stale'
  | 'conflict'
  | 'cancelled'
  | 'invalidRecording';
export type RecordingResult<T> = ResultState<T, { code: RecordingError }>;

export function recordingFailure(code: RecordingError) {
  return { kind: 'left', error: { code } } as const;
}
