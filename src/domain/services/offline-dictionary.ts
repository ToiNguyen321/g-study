/** A dictionary result keeps source identifiers so a selected meaning can be attributed. */
export type DictionarySense = {
  id: string;
  meaning: string;
  phonetic?: string;
  partOfSpeech?: string;
  example?: string;
  source: string;
};

export type DictionaryLookup =
  | { kind: 'match'; senses: DictionarySense[] }
  | { kind: 'missing' }
  | { kind: 'unavailable' }
  | { kind: 'error' };

export interface OfflineDictionary {
  lookup(term: string, signal?: AbortSignal): Promise<DictionaryLookup>;
  batchLookup(
    terms: readonly string[],
    signal?: AbortSignal,
  ): Promise<DictionaryLookup[]>;
}

/** Until a verified pack exists, manual entry remains available and no network is used. */
export const unavailableOfflineDictionary: OfflineDictionary = {
  async lookup() {
    return { kind: 'unavailable' };
  },
  async batchLookup(terms) {
    return terms.map(() => ({ kind: 'unavailable' as const }));
  },
};
