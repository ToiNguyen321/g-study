import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';

export const learningLevels = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type LearningLevel = (typeof learningLevels)[number];
export type Answers = Record<string, string>;
export type Provenance = {
  author: string;
  sourceUrl: string;
  accessedAt: string;
  license: string | null;
  attribution: string;
  review: 'draft' | 'approved' | 'ai-reviewed';
  reviewer: string | null;
  reviewedAt: string | null;
};
export type Question = {
  id: string;
  band: LearningLevel;
  skill: 'vocabulary' | 'grammar' | 'reading';
  prompt: string;
  options: { id: string; text: string }[];
  correctOptionId: string;
  rationaleVi: string;
};
export type PlacementDefinition = {
  version: string;
  provenance: Provenance;
  questions: Question[];
};
export type LessonWord = ImportItem & {
  sourceSegmentId?: string;
  phoneticLocale?: string;
};
export type CatalogWordSaveSummary = {
  added: number;
  alreadySaved: number;
  archived: number;
};
export type LessonDefinition = {
  id: string;
  version: string;
  level: LearningLevel;
  topic: string;
  topicIds?: string[];
  order: number;
  title: string;
  descriptionVi: string;
  sourceText: string;
  provenance: Provenance;
  translations: {
    id?: string;
    start: number;
    end: number;
    source: string;
    translationVi: string;
  }[];
  words: LessonWord[];
  quiz: Question[];
};
export type DeckDefinition = {
  id: string;
  version: string;
  title: string;
  level: LearningLevel;
  topic: string;
  entries: ImportItem[];
  provenance: Provenance;
};
export type ContentCatalog = {
  schemaVersion: 1;
  catalogVersion: string;
  lessons: LessonDefinition[];
  decks: DeckDefinition[];
};
export type LevelPreference = {
  level: LearningLevel;
  source: 'self' | 'placement';
  attemptId: string | null;
  updatedAt: string;
};
export type PlacementResult = {
  scores: Record<LearningLevel, number>;
  recommendation: LearningLevel;
  lowConfidence: boolean;
};
export type PlacementAttempt = {
  id: string;
  definition: PlacementDefinition;
  answers: Answers;
  startedAt: string;
  submittedAt: string | null;
  invalidatedAt: string | null;
  elapsedMs: number | null;
  result: PlacementResult | null;
};
export type LessonProgress = {
  lessonId: string;
  version: string;
  materialId: string;
  completed: boolean;
  unavailable: boolean;
  sourceChanged: boolean;
};
/** Deliberately small guard shared by preferences, catalog validation and backup decoding. */
export function isLearningLevel(value: unknown): value is LearningLevel {
  return learningLevels.some(level => level === value);
}
