import type { ReaderLocation } from '@/domain/entities/reader/reader';
import type {
  DictationAttempt,
  DictationResult,
  DictationScore,
  DictationSnapshot,
  PracticeKind,
} from '@/domain/entities/dictation/dictation';

export type DictationHistory = {
  items: { id: string; updatedAt: string; sentence: number }[];
  hasMore: boolean;
};

export interface DictationRepository {
  open(
    location: ReaderLocation,
    language: string,
    repeat: boolean,
  ): Promise<DictationResult<DictationAttempt>>;
  edit(
    attempt: DictationAttempt,
    change: { answer?: string; reveal?: true },
  ): Promise<DictationResult<DictationAttempt>>;
  submit(
    attempt: DictationAttempt,
    answer: string,
    score: DictationScore,
    usedHelp: boolean,
  ): Promise<DictationResult<DictationAttempt>>;
  readResult(id: string): Promise<DictationResult<DictationSnapshot>>;
  history(
    materialId: string,
    offset: number,
    limit: number,
  ): Promise<DictationResult<DictationHistory>>;
  practiceKind(id: string): Promise<DictationResult<PracticeKind>>;
}
