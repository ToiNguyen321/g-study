import type { ResultState } from '@/core/result-state';
import type { LanguagePair } from '@/domain/entities/translation/translation';

export type OfflineTranslationError = {
  code:
    | 'unsupported'
    | 'modelMissing'
    | 'busy'
    | 'cancelled'
    | 'invalidInput'
    | 'tooLong'
    | 'invalidResponse'
    | 'downloadFailed'
    | 'modelError';
};
export type OfflineTranslationResult<T> = ResultState<
  T,
  OfflineTranslationError
>;
export type OfflineTranslationStatus = {
  supported: boolean;
  ready: boolean;
  /** SDK identification is known; SDK-managed weight revision remains unknown. */
  model: string | null;
};
export const offlineTranslationInputLimit = 2_000;
export const offlineTranslationOutputLimit = 8_000;

/** SDK boundary for EN↔VI. Status never initializes a translator or downloads a model.
 * Download is explicit and indeterminate; callers wait for the SDK rather than fake cancellation.
 * Translate must never download. It retains its lease until native actually settles.
 */
export interface OfflineTranslationRuntime {
  available: boolean;
  operation(): 'downloading' | 'removing' | null;
  subscribe(listener: () => void): () => void;
  cacheGeneration(): number;
  status(): Promise<OfflineTranslationResult<OfflineTranslationStatus>>;
  download(allowCellular: boolean): Promise<OfflineTranslationResult<void>>;
  remove(): Promise<OfflineTranslationResult<void>>;
  translate(
    input: LanguagePair & { text: string },
    signal: AbortSignal,
    priority: 'interactive' | 'article',
  ): Promise<OfflineTranslationResult<string>>;
}

/** Accepts the project's BCP-47 language values without silently detecting input text. */
export function offlineTranslationPair(
  pair: LanguagePair,
): LanguagePair | null {
  const language = (value: string) =>
    /^(en|vi)(?:-[A-Za-z0-9]{2,8})*$/.test(value) ? value.split('-')[0] : null;
  const sourceLanguage = language(pair.sourceLanguage);
  const targetLanguage = language(pair.targetLanguage);
  return sourceLanguage && targetLanguage && sourceLanguage !== targetLanguage
    ? { sourceLanguage, targetLanguage }
    : null;
}

/** Builds a stable local error result; presentation maps its code to the active locale. */
export function offlineTranslationFailure(
  code: OfflineTranslationError['code'],
) {
  return { kind: 'left', error: { code } } as const;
}
