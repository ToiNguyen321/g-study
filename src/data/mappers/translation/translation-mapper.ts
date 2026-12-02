import type { SqliteRow } from '@/data/datasources/local/sqlite/database';
import { readerInteger, readerText } from '@/data/mappers/reader/reader-mapper';
import type { AiLimits } from '@/domain/entities/ai/ai';
import type {
  SegmentTranslation,
  TranslationAssessment,
  TranslationAttempt,
} from '@/domain/entities/translation/translation';
import { parseProviderEnvelope } from '@/domain/use-cases/ai/validation';

function location(row: SqliteRow) {
  return {
    id: readerText(row, 'id'),
    materialId: readerText(row, 'material_id'),
    contentVersion: readerInteger(row, 'content_version'),
    segmentId: readerText(row, 'segment_id'),
    sourceLanguage: readerText(row, 'source_language'),
    targetLanguage: readerText(row, 'target_language'),
    revision: readerInteger(row, 'revision'),
  };
}

export function mapTranslation(row: SqliteRow): SegmentTranslation {
  const common = { ...location(row), text: readerText(row, 'translated_text') };
  if (row.origin === 'manual') {
    return { ...common, origin: 'manual' };
  }
  if (row.origin !== 'ai') {
    throw new Error('Invalid translation origin.');
  }
  return {
    ...common,
    origin: 'ai',
    provider: readerText(row, 'provider'),
    model: readerText(row, 'model'),
  };
}

export function mapTranslationAttempt(row: SqliteRow): TranslationAttempt {
  const { status } = row;
  if (status !== 'draft' && status !== 'submitted') {
    throw new Error('Invalid translation attempt status.');
  }
  return {
    ...location(row),
    referenceText: readerText(row, 'reference_text'),
    userAnswer: readerText(row, 'user_answer'),
    updatedAt: readerText(row, 'updated_at'),
    status,
  };
}

const storedLimits: AiLimits = {
  maxStringLength: 30_000,
  maxItems: 100,
  maxRequestBytes: 120_000,
  maxResponseBytes: 120_000,
  maxAudioBytes: 1,
  timeoutMs: 1,
};

export function mapTranslationAssessment(
  row: SqliteRow,
): TranslationAssessment {
  const metadata = {
    provider: readerText(row, 'provider'),
    model: readerText(row, 'model'),
    promptVersion: readerText(row, 'prompt_version'),
    schemaVersion: readerInteger(row, 'schema_version'),
  };
  const output = parseProviderEnvelope(
    'assessTranslation',
    {
      metadata,
      output: {
        summary: readerText(row, 'summary'),
        score: row.score,
        metrics: JSON.parse(readerText(row, 'metrics')),
        errors: JSON.parse(readerText(row, 'errors')),
        suggestions: JSON.parse(readerText(row, 'suggestions')),
        ...(row.corrected_text === null
          ? {}
          : { correctedText: readerText(row, 'corrected_text') }),
        ...(row.transcript === null
          ? {}
          : { transcript: readerText(row, 'transcript') }),
      },
    },
    metadata,
    storedLimits,
  );
  if (!output) {
    throw new Error('Invalid stored assessment.');
  }
  return {
    id: readerText(row, 'id'),
    createdAt: readerText(row, 'created_at'),
    metadata,
    output,
  };
}
