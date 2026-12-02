import type { ResultState } from '@/core/result-state';
import type { AssessmentIssue } from '@/domain/entities/ai/ai';
import type { SpeakingMode } from '@/domain/entities/speaking/speaking';
import type { TranslationDirection } from '@/domain/entities/translation/translation';

export const mistakeStatuses = ['open', 'resolved'] as const;
export type MistakeStatus = (typeof mistakeStatuses)[number];

export const mistakePracticeTypes = [
  'translation',
  'dictation',
  'speaking',
] as const;
export type MistakePracticeType = (typeof mistakePracticeTypes)[number];

export type Mistake = {
  id: string;
  attemptId: string;
  assessmentId: string;
  errorIndex: number;
  practiceType: MistakePracticeType;
  materialId: string;
  materialTitle: string;
  segmentId: string | null;
  contentVersion: number;
  type: AssessmentIssue['type'];
  original: string;
  correction: string;
  explanation: string;
  referenceText: string;
  userAnswer: string;
  status: MistakeStatus;
  revision: number;
  createdAt: string;
  updatedAt: string;
  sourceCurrent: boolean;
  canRetry: boolean;
  sourceDirection?: TranslationDirection;
  speakingMode?: SpeakingMode;
};

export type MistakeFilter = {
  status: MistakeStatus;
  type?: AssessmentIssue['type'];
  practiceType?: MistakePracticeType;
  materialId?: string;
};

export type SavedMistakeRef = {
  assessmentId: string;
  errorIndex: number;
  mistakeId: string;
};

export type MistakeErrorCode =
  | 'storage'
  | 'notFound'
  | 'conflict'
  | 'validation';
export type MistakeError = { code: MistakeErrorCode };
export type MistakeResult<T> = ResultState<T, MistakeError>;

export function mistakeFailure(code: MistakeErrorCode) {
  return { kind: 'left', error: { code } } as const;
}
