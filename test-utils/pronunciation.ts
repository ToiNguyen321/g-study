import type { PronunciationDetails } from '@/domain/entities/pronunciation/pronunciation';

/** Synthetic acoustic evidence only; this fixture is never a model-quality claim. */
export function pronunciationDetails(
  text = 'Hello there.',
): PronunciationDetails {
  const word = text.split(/[\s.!]+/)[0];
  return {
    version: 1,
    engineVersion: 'test-engine',
    artifactVersion: 'test-en',
    scoringVersion: 'test-scoring',
    locale: 'en-US',
    durationMs: 1400,
    rawScores: {
      overall: 0.8,
      accuracy: 0.7,
      scale: 'unit-interval',
      overallMetric: 'scores.total',
      accuracyMetric: 'scores.accuracy',
    },
    words: [
      {
        text: word,
        startUtf16: 0,
        endUtf16: word.length,
        startMs: 0,
        endMs: 1000,
        score: 60,
        rawProbability: 0.6,
        phones: [
          {
            expected: 'h',
            kind: 'unknown',
            score: 50,
            rawProbability: 0.5,
            startMs: 0,
            endMs: 1000,
          },
        ],
      },
    ],
    limitations: [],
  };
}
