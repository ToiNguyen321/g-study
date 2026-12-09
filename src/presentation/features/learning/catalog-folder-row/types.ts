import type { LearningLevel } from '@/domain/learning/content';
/** Virtual folders share official metadata IDs; opening a folder never copies or downloads content. */
export type CatalogFolder = {
  key: string;
  folderType: 'level' | 'topic' | 'all';
  level: LearningLevel | null;
  topic: string | null;
  count: number;
  downloaded: number;
};
