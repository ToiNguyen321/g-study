import type { LearningLevel } from '@/domain/learning/content';
export type DownloadEntry =
  | { level?: LearningLevel; topic?: string; all?: boolean; itemKey?: string }
  | undefined;
