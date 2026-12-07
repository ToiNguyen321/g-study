import { pronunciationFailure } from '@/domain/entities/pronunciation/pronunciation';
import type { PronunciationError } from '@/domain/entities/pronunciation/pronunciation';
import type {
  PronunciationRequest,
  PronunciationRuntime,
  PronunciationStatus,
} from '@/domain/services/pronunciation';

import { offlineInference } from './inference';
import { mapPronunciadaResult } from './pronunciada-result';

/** Platform implementation must validate media sandbox/checksum, decode bounded
 * mono16k PCM and obtain the exact local text target before invoking C++. PCM,
 * arbitrary file paths and tensors cannot cross this interface. The implementation
 * is injected by the platform composition; quality approval remains separate.
 */
export interface AcousticDriver {
  status(): Promise<PronunciationStatus>;
  score(
    request: PronunciationRequest,
    signal: AbortSignal,
  ): Promise<{
    json: string;
    target: unknown;
    durationMs: number;
    engineVersion: string;
    artifactVersion: string;
    scoringVersion: string;
  }>;
  close(): Promise<void>;
}

/** Carries only a stable code across a local adapter boundary, never SDK text. */
export class AcousticDriverFailure extends Error {
  constructor(readonly code: PronunciationError['code']) {
    super(code);
  }
}

/** Shares the T24 lease until real native work and teardown settle. Cancellation
 * invalidates publication; it must never free ORT while its worker is using it.
 * Activation is separate from downloading/preparing a candidate artifact.
 */
export function createPronunciationRuntime(
  driver: AcousticDriver | undefined,
  qualityApproved = false,
): PronunciationRuntime {
  const available = driver !== undefined && qualityApproved;
  return {
    available,
    async status() {
      if (!driver)
        return {
          kind: 'right',
          value: {
            supported: false,
            resource: 'missing',
            engineVersion: null,
            artifactVersion: null,
            scoringVersion: null,
          },
        };
      try {
        const status = await driver.status();
        return {
          kind: 'right',
          value: { ...status, supported: available && status.supported },
        };
      } catch {
        return pronunciationFailure('engineError');
      }
    },
    async assess(request, signal) {
      if (signal.aborted) return pronunciationFailure('cancelled');
      if (!driver || !available) return pronunciationFailure('unsupported');
      // Capture all scalars before waiting for another engine's eviction.
      const captured = {
        ...request,
        attempt: { ...request.attempt, asset: { ...request.attempt.asset } },
      };
      try {
        const result = await offlineInference.run(
          async active => {
            if (active.aborted) return pronunciationFailure('cancelled');
            try {
              const output = await driver.score(captured, active);
              if (active.aborted) return pronunciationFailure('cancelled');
              return mapPronunciadaResult({
                ...output,
                referenceText: captured.attempt.referenceText,
              });
            } finally {
              await driver.close();
            }
          },
          signal,
          'pronunciation',
        );
        return result.kind === 'completed'
          ? result.value
          : pronunciationFailure(result.kind === 'busy' ? 'busy' : 'cancelled');
      } catch (error) {
        return pronunciationFailure(
          signal.aborted
            ? 'cancelled'
            : error instanceof AcousticDriverFailure
            ? error.code
            : 'engineError',
        );
      }
    },
  };
}
