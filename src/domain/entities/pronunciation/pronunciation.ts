import type { ResultState } from '@/core/result-state';

export const pronunciationDetailsVersion = 1;
export const pronunciationMaxResultBytes = 128 * 1024;
export const pronunciationMaxTextLength = 200;
export const pronunciationFastDurationMs = 30_000;

export type PronunciationPhone = {
  expected: string;
  observed?: string;
  score: number | null;
  rawProbability: number | null;
  startMs?: number;
  endMs?: number;
  kind: 'matched' | 'substitution' | 'omission' | 'unknown';
};
export type PronunciationWord = {
  startUtf16: number;
  endUtf16: number;
  text: string;
  startMs?: number;
  endMs?: number;
  score: number | null;
  rawProbability: number | null;
  phones: PronunciationPhone[];
};

/** Versioned acoustic evidence. Raw expert heads use [0,1]; word/phone probability
 * means acceptance probability, not a recognized phone identity or confidence.
 * Delivery/accent/nativeness metrics are intentionally outside the v1 contract.
 */
export type PronunciationDetails = {
  version: 1;
  engineVersion: string;
  artifactVersion: string;
  scoringVersion: string;
  locale: 'en-US';
  durationMs: number;
  rawScores: {
    overall: number;
    accuracy: number;
    scale: 'unit-interval';
    overallMetric: 'scores.total';
    accuracyMetric: 'scores.accuracy';
  };
  words: PronunciationWord[];
  limitations: string[];
};

export type PronunciationError = {
  code:
    | 'unsupported'
    | 'modelMissing'
    | 'packPreparing'
    | 'unsupportedText'
    | 'insufficientAudio'
    | 'tooLong'
    | 'invalidResult'
    | 'unsupportedVersion'
    | 'busy'
    | 'cancelled'
    | 'stale'
    | 'missing'
    | 'storage'
    | 'conflict'
    | 'engineError';
};
export type PronunciationResult<T> = ResultState<T, PronunciationError>;

/** One lowercase UUID per scoring action; a retry deliberately creates another action. */
export function isPronunciationJobId(value: string) {
  return /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}

/** Stable error result; native messages and paths must never reach UI or logs. */
export function pronunciationFailure(code: PronunciationError['code']) {
  return { kind: 'left', error: { code } } as const;
}
