import type { ResultState } from '@/core/result-state';

export const assessmentErrorTypes = [
  'grammar',
  'vocabulary',
  'translation',
  'spelling',
  'listening',
  'pronunciation',
  'fluency',
  'other',
] as const;
export const assessmentSeverities = ['low', 'medium', 'high'] as const;

export type AssessmentIssue = {
  type: (typeof assessmentErrorTypes)[number];
  original: string;
  correction: string;
  explanation: string;
  severity: (typeof assessmentSeverities)[number];
};

export type AssessmentPayload = {
  summary: string;
  score: number | null;
  metrics: Record<string, number>;
  correctedText?: string;
  transcript?: string;
  errors: AssessmentIssue[];
  suggestions: string[];
};

export type AudioPayload = { bytes: Uint8Array; mimeType: string };
export type SpeechSettings = Record<string, string | number | boolean>;

export type AiInputs = {
  explainVocabulary: {
    term: string;
    context: string;
    sourceLanguage: string;
    explanationLanguage: string;
  };
  translate: { text: string; sourceLanguage: string; targetLanguage: string };
  translateBatch: {
    items: { id: string; text: string }[];
    sourceLanguage: string;
    targetLanguage: string;
  };
  assessTranslation: {
    referenceText: string;
    userAnswer: string;
    sourceLanguage: string;
    targetLanguage: string;
  };
  synthesize: {
    text: string;
    locale: string;
    voice: string;
    settings: SpeechSettings;
  };
  assessSpeaking: {
    referenceText: string;
    audio: AudioPayload;
    locale: string;
    mode: 'listenRepeat' | 'readAloud' | 'shadowing';
  };
};

export type AiOutputs = {
  explainVocabulary: {
    normalizedForm: string;
    meaning: string;
    phonetic?: string;
    partOfSpeech?: string;
    example?: string;
    exampleTranslation?: string;
  };
  translate: { translatedText: string };
  translateBatch: { translations: { id: string; translatedText: string }[] };
  assessTranslation: AssessmentPayload;
  synthesize: AudioPayload;
  assessSpeaking: AssessmentPayload;
};

export type AiTask = keyof AiInputs;
export type CacheableAiTask = 'explainVocabulary' | 'translate';
export type AiRequest<T extends AiTask = AiTask> = {
  [K in T]: K extends 'assessTranslation' | 'assessSpeaking'
    ? { task: K; input: AiInputs[K]; attemptId: string }
    : { task: K; input: AiInputs[K] };
}[T];

export type AiMetadata = {
  provider: string;
  model: string;
  promptVersion: string;
  schemaVersion: number;
};

export type AiResponse<T extends AiTask> = {
  task: T;
  metadata: AiMetadata;
  output: AiOutputs[T];
  source: 'provider' | 'cache';
};

export type AiFailureCode =
  | 'disabled'
  | 'notConfigured'
  | 'unsupported'
  | 'consentRequired'
  | 'invalidInput'
  | 'payloadTooLarge'
  | 'invalidResponse'
  | 'offline'
  | 'cancelled'
  | 'timeout'
  | 'unauthorized'
  | 'quota'
  | 'unavailable'
  | 'storage';

export type AiResult<T> = ResultState<T, { code: AiFailureCode }>;

export type AiLimits = {
  maxStringLength: number;
  maxItems: number;
  maxRequestBytes: number;
  maxResponseBytes: number;
  maxAudioBytes: number;
  timeoutMs: number;
};

export function aiFailure(code: AiFailureCode) {
  return { kind: 'left', error: { code } } as const;
}
