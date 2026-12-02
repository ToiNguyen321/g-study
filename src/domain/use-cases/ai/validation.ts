import {
  assessmentErrorTypes,
  assessmentSeverities,
} from '@/domain/entities/ai/ai';
import type {
  AiLimits,
  AiMetadata,
  AiOutputs,
  AiRequest,
  AiTask,
  AssessmentIssue,
  AssessmentPayload,
  AudioPayload,
} from '@/domain/entities/ai/ai';
import type { ProviderRequest } from '@/domain/services/ai/ports';

function object(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null
    ? (value as Record<string, unknown>)
    : null;
}

export function validateLimits(limits: AiLimits) {
  return (
    [
      limits.maxStringLength,
      limits.maxItems,
      limits.maxRequestBytes,
      limits.maxResponseBytes,
      limits.maxAudioBytes,
      limits.timeoutMs,
    ].every(value => Number.isSafeInteger(value) && value > 0) &&
    limits.timeoutMs <= 2_147_483_647
  );
}

function string(
  value: unknown,
  limits: AiLimits,
  allowEmpty = false,
): value is string {
  return (
    typeof value === 'string' &&
    value.length <= limits.maxStringLength &&
    (allowEmpty || value.trim().length > 0)
  );
}

export function validAttemptId(value: unknown, limits: AiLimits) {
  return string(value, limits);
}

function language(value: unknown, limits: AiLimits): value is string {
  return (
    string(value, limits) && /^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(value)
  );
}

function safeKey(key: string) {
  return !['__proto__', 'constructor', 'prototype'].includes(key);
}

function audio(value: unknown, limits: AiLimits): AudioPayload | null {
  const record = object(value);
  const bytes = record?.bytes;
  const mimeType = record?.mimeType;
  return bytes instanceof Uint8Array &&
    bytes.byteLength > 0 &&
    bytes.byteLength <= limits.maxAudioBytes &&
    string(mimeType, limits) &&
    /^audio\/[A-Za-z0-9.+-]+$/.test(mimeType)
    ? { bytes, mimeType }
    : null;
}

export function validateMetadata(
  value: unknown,
  limits: AiLimits,
): AiMetadata | null {
  const record = object(value);
  if (!record) {
    return null;
  }
  const { provider, model, promptVersion, schemaVersion } = record;
  return string(provider, limits) &&
    string(model, limits) &&
    string(promptVersion, limits) &&
    typeof schemaVersion === 'number' &&
    Number.isSafeInteger(schemaVersion) &&
    schemaVersion >= 1
    ? { provider, model, promptVersion, schemaVersion }
    : null;
}

/** Returns the whitelisted provider input. Local attempt IDs are intentionally omitted. */
export function prepareProviderRequest(
  request: Pick<AiRequest, 'task' | 'input'>,
  metadata: AiMetadata,
  limits: AiLimits,
): ProviderRequest | null {
  const input = object(request.input);
  if (!input) {
    return null;
  }
  switch (request.task) {
    case 'explainVocabulary': {
      const { term, context, sourceLanguage, explanationLanguage } = input;
      return string(term, limits) &&
        string(context, limits, true) &&
        language(sourceLanguage, limits) &&
        language(explanationLanguage, limits)
        ? {
            task: request.task,
            metadata,
            input: { term, context, sourceLanguage, explanationLanguage },
          }
        : null;
    }
    case 'translate': {
      const { text, sourceLanguage, targetLanguage } = input;
      return string(text, limits) &&
        language(sourceLanguage, limits) &&
        language(targetLanguage, limits)
        ? {
            task: request.task,
            metadata,
            input: { text, sourceLanguage, targetLanguage },
          }
        : null;
    }
    case 'translateBatch': {
      const { items, sourceLanguage, targetLanguage } = input;
      if (
        !Array.isArray(items) ||
        items.length === 0 ||
        items.length > limits.maxItems ||
        !language(sourceLanguage, limits) ||
        !language(targetLanguage, limits)
      ) {
        return null;
      }
      const normalizedItems: { id: string; text: string }[] = [];
      for (const item of items) {
        const entry = object(item);
        if (
          !entry ||
          !string(entry.id, limits) ||
          !string(entry.text, limits)
        ) {
          return null;
        }
        normalizedItems.push({ id: entry.id, text: entry.text });
      }
      return {
        task: request.task,
        metadata,
        input: { items: normalizedItems, sourceLanguage, targetLanguage },
      };
    }
    case 'assessTranslation': {
      const { referenceText, userAnswer, sourceLanguage, targetLanguage } =
        input;
      return string(referenceText, limits) &&
        string(userAnswer, limits) &&
        language(sourceLanguage, limits) &&
        language(targetLanguage, limits)
        ? {
            task: request.task,
            metadata,
            input: {
              referenceText,
              userAnswer,
              sourceLanguage,
              targetLanguage,
            },
          }
        : null;
    }
    case 'synthesize': {
      const { text, locale, voice } = input;
      const settings = object(input.settings);
      if (
        !string(text, limits) ||
        !language(locale, limits) ||
        !string(voice, limits) ||
        !settings
      ) {
        return null;
      }
      const values: [string, string | number | boolean][] = [];
      for (const [key, value] of Object.entries(settings)) {
        if (
          values.length >= limits.maxItems ||
          !safeKey(key) ||
          !string(key, limits) ||
          !(
            typeof value === 'boolean' ||
            (typeof value === 'number' && Number.isFinite(value)) ||
            string(value, limits, true)
          )
        ) {
          return null;
        }
        values.push([key, value]);
      }
      values.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return {
        task: request.task,
        metadata,
        input: { text, locale, voice, settings: Object.fromEntries(values) },
      };
    }
    case 'assessSpeaking': {
      const { referenceText, locale, mode } = input;
      const recording = audio(input.audio, limits);
      return string(referenceText, limits) &&
        language(locale, limits) &&
        (mode === 'listenRepeat' ||
          mode === 'readAloud' ||
          mode === 'shadowing') &&
        recording
        ? {
            task: request.task,
            metadata,
            input: { referenceText, locale, mode, audio: recording },
          }
        : null;
    }
  }
}

function optional(value: unknown, limits: AiLimits): string | undefined | null {
  return value === undefined
    ? undefined
    : string(value, limits, true)
    ? value
    : null;
}

function percentage(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
  );
}

function assessment(
  value: unknown,
  limits: AiLimits,
): AssessmentPayload | null {
  const data = object(value);
  const metrics = object(data?.metrics);
  if (
    !data ||
    !metrics ||
    !string(data.summary, limits) ||
    (data.score !== null && !percentage(data.score)) ||
    !Array.isArray(data.errors) ||
    data.errors.length > limits.maxItems ||
    !Array.isArray(data.suggestions) ||
    data.suggestions.length > limits.maxItems
  ) {
    return null;
  }

  const checkedMetrics: [string, number][] = [];
  for (const [key, metric] of Object.entries(metrics)) {
    if (
      checkedMetrics.length >= limits.maxItems ||
      !safeKey(key) ||
      !string(key, limits) ||
      !percentage(metric)
    ) {
      return null;
    }
    checkedMetrics.push([key, metric]);
  }
  const errors: AssessmentIssue[] = [];
  for (const item of data.errors) {
    const issue = object(item);
    const type = assessmentErrorTypes.find(
      candidate => candidate === issue?.type,
    );
    const severity = assessmentSeverities.find(
      candidate => candidate === issue?.severity,
    );
    if (
      !issue ||
      !type ||
      !severity ||
      !string(issue.original, limits, true) ||
      !string(issue.correction, limits, true) ||
      !string(issue.explanation, limits)
    ) {
      return null;
    }
    errors.push({
      type,
      severity,
      original: issue.original,
      correction: issue.correction,
      explanation: issue.explanation,
    });
  }
  const suggestions: string[] = [];
  for (const suggestion of data.suggestions) {
    if (!string(suggestion, limits)) {
      return null;
    }
    suggestions.push(suggestion);
  }
  const correctedText = optional(data.correctedText, limits);
  const transcript = optional(data.transcript, limits);
  return correctedText === null || transcript === null
    ? null
    : {
        summary: data.summary,
        score: data.score,
        metrics: Object.fromEntries(checkedMetrics),
        correctedText,
        transcript,
        errors,
        suggestions,
      };
}

const parseOutput: {
  [K in AiTask]: (raw: unknown, limits: AiLimits) => AiOutputs[K] | null;
} = {
  explainVocabulary(raw, limits) {
    const value = object(raw);
    if (
      !value ||
      !string(value.normalizedForm, limits) ||
      !string(value.meaning, limits)
    ) {
      return null;
    }
    const phonetic = optional(value.phonetic, limits);
    const partOfSpeech = optional(value.partOfSpeech, limits);
    const example = optional(value.example, limits);
    const exampleTranslation = optional(value.exampleTranslation, limits);
    if (
      phonetic === null ||
      partOfSpeech === null ||
      example === null ||
      exampleTranslation === null
    ) {
      return null;
    }
    return {
      normalizedForm: value.normalizedForm,
      meaning: value.meaning,
      phonetic,
      partOfSpeech,
      example,
      exampleTranslation,
    };
  },
  translate(raw, limits) {
    const value = object(raw);
    return value && string(value.translatedText, limits)
      ? { translatedText: value.translatedText }
      : null;
  },
  translateBatch(raw, limits) {
    const value = object(raw);
    if (
      !value ||
      !Array.isArray(value.translations) ||
      value.translations.length === 0 ||
      value.translations.length > limits.maxItems
    ) {
      return null;
    }
    const translations: { id: string; translatedText: string }[] = [];
    for (const entry of value.translations) {
      const item = object(entry);
      if (
        !item ||
        !string(item.id, limits) ||
        !string(item.translatedText, limits)
      ) {
        return null;
      }
      translations.push({
        id: item.id,
        translatedText: item.translatedText,
      });
    }
    return { translations };
  },
  assessTranslation: assessment,
  assessSpeaking: assessment,
  synthesize: audio,
};

export function parseProviderEnvelope<T extends AiTask>(
  task: T,
  raw: unknown,
  expected: AiMetadata,
  limits: AiLimits,
): AiOutputs[T] | null {
  const envelope = object(raw);
  const metadata = validateMetadata(envelope?.metadata, limits);
  if (
    !metadata ||
    metadata.provider !== expected.provider ||
    metadata.model !== expected.model ||
    metadata.promptVersion !== expected.promptVersion ||
    metadata.schemaVersion !== expected.schemaVersion
  ) {
    return null;
  }
  return parseOutput[task](envelope?.output, limits);
}

/** Counts UTF-8 bytes without relying on native TextEncoder availability. */
export function utf8Bytes(text: string) {
  let bytes = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    bytes +=
      codePoint <= 0x7f
        ? 1
        : codePoint <= 0x7ff
        ? 2
        : codePoint <= 0xffff
        ? 3
        : 4;
  }
  return bytes;
}
