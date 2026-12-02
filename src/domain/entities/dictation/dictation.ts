import type { ResultState } from '@/core/result-state';
import type { ReaderLocation } from '@/domain/entities/reader/reader';

export const dictationAlgorithm = 'token-edit-distance';
export const dictationVersion = 'dictation-1';
export const dictationTokenLimit = 512;
export const dictationTextLimit = 30_000;

export type DictationEdit =
  | { kind: 'missing'; expected: string }
  | { kind: 'extra'; actual: string }
  | { kind: 'replacement'; expected: string; actual: string };

export type DictationScore = {
  score: number;
  distance: number;
  referenceTokens: number;
  edits: DictationEdit[];
};

export type DictationAttempt = ReaderLocation & {
  id: string;
  revision: number;
  status: 'draft' | 'submitted';
  referenceText: string;
  userAnswer: string;
  transcriptRevealed: boolean;
};

export type DictationSnapshot = {
  attempt: DictationAttempt;
  assessment: DictationScore & { id: string; version: string };
};

export type PracticeKind = 'translation' | 'dictation' | 'speaking';
export type DictationErrorCode =
  | 'storage'
  | 'notFound'
  | 'archived'
  | 'stale'
  | 'conflict'
  | 'tooLong'
  | 'emptyReference';
export type DictationResult<T> = ResultState<T, { code: DictationErrorCode }>;

export function dictationFailure(code: DictationErrorCode) {
  return { kind: 'left', error: { code } } as const;
}
