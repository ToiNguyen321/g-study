import type { MaterialScope } from '@/domain/entities/material/material';
import {
  pronunciationFailure,
  pronunciationFastDurationMs,
  pronunciationMaxTextLength,
  isPronunciationJobId,
} from '@/domain/entities/pronunciation/pronunciation';
import type {
  PronunciationRepository,
  PronunciationRuntime,
} from '@/domain/services/pronunciation';

import { parsePronunciationDetails } from './validation';

/** Explicit post-submission acoustic assessment; cancellation never edits the
 * attempt. New retries use new job UUIDs; duplicate taps share this attempt guard.
 */
export function createPronunciationAssessment(
  scope: MaterialScope,
  repository: PronunciationRepository,
  runtime: PronunciationRuntime,
  publicationGuard: () => () => boolean,
) {
  const jobs = new Set<string>();
  return {
    available: runtime.available,
    status: () => runtime.status(),
    history: (attemptId: string) => repository.list(attemptId),
    async assess(
      attemptId: string,
      options: { jobId: string; summary: string; signal: AbortSignal },
    ) {
      if (options.signal.aborted) return pronunciationFailure('cancelled');
      if (
        !isPronunciationJobId(options.jobId) ||
        !options.summary.trim() ||
        options.summary.length > 1000
      )
        return pronunciationFailure('invalidResult');
      if (!runtime.available) return pronunciationFailure('unsupported');
      if (jobs.has(attemptId)) return pronunciationFailure('busy');
      jobs.add(attemptId);
      const guard = publicationGuard();
      const current = () => !options.signal.aborted && guard();
      try {
        const snapshot = await repository.readSubmitted(attemptId);
        if (!current()) return pronunciationFailure('cancelled');
        if (snapshot.kind === 'left') return snapshot;
        const attempt = snapshot.value;
        if (
          attempt.locale !== 'en-US' ||
          !['readAloud', 'listenRepeat'].includes(attempt.mode)
        )
          return pronunciationFailure('unsupported');
        if (!attempt.referenceText.trim())
          return pronunciationFailure('unsupportedText');
        if (
          attempt.referenceText.length > pronunciationMaxTextLength ||
          attempt.referenceText.trim().split(/\s+/).length > 40 ||
          attempt.asset.durationMs > pronunciationFastDurationMs
        )
          return pronunciationFailure('tooLong');
        const status = await runtime.status();
        if (!current()) return pronunciationFailure('cancelled');
        if (status.kind === 'left') return status;
        if (!status.value.supported) return pronunciationFailure('unsupported');
        if (status.value.resource === 'preparing')
          return pronunciationFailure('packPreparing');
        if (status.value.resource !== 'ready')
          return pronunciationFailure('modelMissing');
        const output = await runtime.assess(
          { ...scope, jobId: options.jobId, attempt },
          options.signal,
        );
        if (!current()) return pronunciationFailure('cancelled');
        if (output.kind === 'left') return output;
        const details = parsePronunciationDetails(
          output.value,
          attempt.referenceText,
          attempt.asset.durationMs,
        );
        if (
          !details ||
          details.engineVersion !== status.value.engineVersion ||
          details.artifactVersion !== status.value.artifactVersion ||
          details.scoringVersion !== status.value.scoringVersion
        )
          return pronunciationFailure('invalidResult');
        return await repository.append(
          { attempt, jobId: options.jobId, summary: options.summary, details },
          current,
        );
      } catch {
        return pronunciationFailure(current() ? 'engineError' : 'cancelled');
      } finally {
        jobs.delete(attemptId);
      }
    },
  };
}
