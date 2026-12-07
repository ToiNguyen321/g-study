import type {
  AiInputs,
  AiOutputs,
  AssessmentIssue,
} from '@/domain/entities/ai/ai';
import { utf8Bytes } from '@/domain/use-cases/ai/validation';

type Parsed<T> =
  | { status: 'ok'; output: T }
  | { status: 'insufficient' | 'unsafe' };
type RecordValue = Record<string, unknown>;
const record = (v: unknown): v is RecordValue =>
  v !== null && typeof v === 'object' && !Array.isArray(v);
const keys = (v: RecordValue, allowed: string[]) =>
  Object.keys(v).every(k => allowed.includes(k));
const text = (v: unknown): v is string =>
  typeof v === 'string' &&
  !!v.trim() &&
  v.length <= 1200 &&
  !Array.from(v).some(c => {
    const code = c.charCodeAt(0);
    return (code < 32 && code !== 9 && code !== 10) || code === 127;
  }) &&
  !/[<>]|```|https?:\/\/|www\./i.test(v);

function decode(raw: string): RecordValue | null {
  if (utf8Bytes(raw) > 32768) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return record(value) ? value : null;
  } catch {
    return null;
  }
}
function refusal(value: RecordValue) {
  return (value.status === 'unsafe' || value.status === 'insufficient') &&
    keys(value, ['status'])
    ? ({ status: value.status } as const)
    : null;
}

/** Rejects model IPA/POS, extra fields, partial examples and malformed JSON.
 * Dictionary enrichment belongs to the trusted caller, outside the model output.
 */
export function parseOfflineVocabulary(
  raw: string,
  term: string,
): Parsed<AiOutputs['explainVocabulary']> | null {
  const value = decode(raw);
  if (!value) return null;
  const refused = refusal(value);
  if (refused) return refused;
  if (
    value.status !== 'ok' ||
    !keys(value, ['status', 'meaning', 'example', 'exampleTranslation']) ||
    !text(value.meaning) ||
    ((value.example !== undefined || value.exampleTranslation !== undefined) &&
      (!text(value.example) || !text(value.exampleTranslation)))
  )
    return null;
  return {
    status: 'ok',
    output: {
      normalizedForm: term,
      meaning: value.meaning,
      ...(text(value.example) && text(value.exampleTranslation)
        ? {
            example: value.example,
            exampleTranslation: value.exampleTranslation,
          }
        : {}),
    },
  };
}

/** Validates evidence against the immutable answer. No overlap-based score,
 * manufactured metric, or silent salvage of partially invalid assessments.
 * Shape/evidence validation cannot establish semantic accuracy or model safety.
 */
export function parseOfflineTranslationAssessment(
  raw: string,
  input: AiInputs['assessTranslation'],
): Parsed<AiOutputs['assessTranslation']> | null {
  const value = decode(raw);
  if (!value) return null;
  const refused = refusal(value);
  if (refused) return refused;
  if (
    value.status !== 'ok' ||
    !keys(value, [
      'status',
      'summary',
      'errors',
      'suggestions',
      'correctedText',
    ]) ||
    !text(value.summary) ||
    !Array.isArray(value.errors) ||
    value.errors.length > 6 ||
    !Array.isArray(value.suggestions) ||
    value.suggestions.length > 4 ||
    !value.suggestions.every(text) ||
    (value.correctedText !== undefined && !text(value.correctedText))
  )
    return null;
  const errors: AssessmentIssue[] = [];
  for (const item of value.errors) {
    if (
      !record(item) ||
      !keys(item, [
        'type',
        'original',
        'correction',
        'explanation',
        'severity',
      ]) ||
      !text(item.original) ||
      !input.userAnswer.includes(item.original) ||
      !text(item.correction) ||
      item.original === item.correction ||
      !text(item.explanation) ||
      (item.type !== 'grammar' &&
        item.type !== 'vocabulary' &&
        item.type !== 'translation' &&
        item.type !== 'spelling') ||
      (item.severity !== 'low' &&
        item.severity !== 'medium' &&
        item.severity !== 'high') ||
      errors.some(error => error.original === item.original)
    )
      return null;
    errors.push({
      type: item.type,
      original: item.original,
      correction: item.correction,
      explanation: item.explanation,
      severity: item.severity,
    });
  }
  return {
    status: 'ok',
    output: {
      summary: value.summary,
      score: null,
      metrics: {},
      errors,
      suggestions: value.suggestions,
      ...(text(value.correctedText)
        ? { correctedText: value.correctedText }
        : {}),
    },
  };
}
