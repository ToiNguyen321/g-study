import {
  mistakeFailure,
  mistakeStatuses,
} from '@/domain/entities/mistake/mistake';
import type {
  MistakeFilter,
  MistakeStatus,
} from '@/domain/entities/mistake/mistake';
import type { MistakeRepository } from '@/domain/repositories/mistake-repository';

/** Manages idempotent mistake capture from saved assessments and manual triage. */
export function createMistakes(repository: MistakeRepository) {
  return {
    saveFromAssessment(assessmentId: string, errorIndex: number) {
      if (
        !assessmentId.trim() ||
        !Number.isSafeInteger(errorIndex) ||
        errorIndex < 0
      ) {
        return Promise.resolve(mistakeFailure('validation'));
      }
      return repository.saveFromAssessment(assessmentId, errorIndex);
    },
    savedForAttempt(attemptId: string) {
      if (!attemptId.trim()) {
        return Promise.resolve(mistakeFailure('validation'));
      }
      return repository.savedForAttempt(attemptId);
    },
    list(filter: MistakeFilter) {
      if (!mistakeStatuses.includes(filter.status)) {
        return Promise.resolve(mistakeFailure('validation'));
      }
      return repository.list(filter);
    },
    get(id: string) {
      if (!id.trim()) {
        return Promise.resolve(mistakeFailure('validation'));
      }
      return repository.get(id);
    },
    setStatus(input: { id: string; revision: number; status: MistakeStatus }) {
      if (
        !input.id.trim() ||
        !Number.isSafeInteger(input.revision) ||
        input.revision < 1 ||
        !mistakeStatuses.includes(input.status)
      ) {
        return Promise.resolve(mistakeFailure('validation'));
      }
      return repository.setStatus(input);
    },
  };
}
