import type {
  Mistake,
  MistakeFilter,
  MistakeResult,
  MistakeStatus,
  SavedMistakeRef,
} from '@/domain/entities/mistake/mistake';

export interface MistakeRepository {
  saveFromAssessment(
    assessmentId: string,
    errorIndex: number,
  ): Promise<MistakeResult<Mistake>>;
  savedForAttempt(attemptId: string): Promise<MistakeResult<SavedMistakeRef[]>>;
  list(filter: MistakeFilter): Promise<MistakeResult<Mistake[]>>;
  get(id: string): Promise<MistakeResult<Mistake>>;
  setStatus(input: {
    id: string;
    revision: number;
    status: MistakeStatus;
  }): Promise<MistakeResult<Mistake>>;
}
