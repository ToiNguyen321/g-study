import type { AiMetadata, AssessmentPayload } from '@/domain/entities/ai/ai';
import type { ReaderLocation } from '@/domain/entities/reader/reader';

export type LanguagePair = { sourceLanguage: string; targetLanguage: string };
export type TranslationDirection = 'forward' | 'reverse';

export type TranslationProvenance =
  | { origin: 'manual' }
  | { origin: 'ai'; provider: string; model: string };

export type SegmentTranslation = ReaderLocation &
  LanguagePair &
  TranslationProvenance & { id: string; text: string; revision: number };

export type TranslationAttempt = ReaderLocation &
  LanguagePair & {
    id: string;
    revision: number;
    referenceText: string;
    userAnswer: string;
    status: 'draft' | 'submitted';
    updatedAt: string;
  };

export type TranslationHistoryItem = Pick<
  TranslationAttempt,
  'id' | 'updatedAt'
> & { promptPreview: string };

export type TranslationAssessment = {
  id: string;
  createdAt: string;
  metadata: AiMetadata;
  output: AssessmentPayload;
};

export type TranslationResultSnapshot = {
  attempt: TranslationAttempt;
  assessments: TranslationAssessment[];
};

export const translationTextLimit = 30_000;
