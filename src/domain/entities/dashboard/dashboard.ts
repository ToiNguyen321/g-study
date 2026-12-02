import type { ResultState } from '@/core/result-state';
import type { MistakePracticeType } from '@/domain/entities/mistake/mistake';

export type ContinueReadingSummary = {
  materialId: string;
  materialTitle: string;
  segmentId: string;
  contentVersion: number;
  sentenceNumber: number;
  totalSentences: number;
};

export type RecentAttemptItem = {
  id: string;
  type: MistakePracticeType;
  materialId: string;
  materialTitle: string;
  segmentId: string;
  updatedAt: string;
  score: number | null;
};

export type TodaySummary = {
  targetLanguage: string;
  dueCardsCount: number;
  activeVocabularyCount: number;
  continueReading: ContinueReadingSummary | null;
  recentAttempts: RecentAttemptItem[];
};

export type ProgressSummary = {
  targetLanguage: string;
  activeVocabularyCount: number;
  reviewLogsCount: number;
  submittedAttemptsCount: number;
  activeLocalDaysCount: number;
  recentAttempts: RecentAttemptItem[];
};

export type DashboardError = { code: 'storage' | 'notFound' };
export type DashboardResult<T> = ResultState<T, DashboardError>;

export function dashboardFailure(code: DashboardError['code']) {
  return { kind: 'left', error: { code } } as const;
}
