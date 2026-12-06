import type { SqliteExecutor } from '@/data/datasources/local/sqlite/database';
import { englishLanguageProcessor } from '@/domain/services/english-language-processor';
import type {
  DictionaryLookup,
  DictionarySense,
  OfflineDictionary,
} from '@/domain/services/offline-dictionary';

const maxResultBytes = 4 * 1024 * 1024;
const maxCacheKeys = 512;

/** Indexed exact lookup, bounded LRU, ordered batch results, and cooperative cancellation between SQL chunks. */
export function createDictionaryLookup(
  database: SqliteExecutor,
  source: string,
): OfflineDictionary {
  const cache = new Map<string, { senses: DictionarySense[]; bytes: number }>();
  let cacheBytes = 0;
  function remember(key: string, senses: DictionarySense[]) {
    const bytes = (key.length + JSON.stringify(senses).length) * 2;
    if (bytes > maxResultBytes) return;
    const previous = cache.get(key);
    if (previous) {
      cacheBytes -= previous.bytes;
      cache.delete(key);
    }
    while (cache.size >= maxCacheKeys || cacheBytes + bytes > maxResultBytes) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cacheBytes -= cache.get(oldest)!.bytes;
      cache.delete(oldest);
    }
    cache.set(key, { senses, bytes });
    cacheBytes += bytes;
  }
  async function batchLookup(
    terms: readonly string[],
    signal?: AbortSignal,
  ): Promise<DictionaryLookup[]> {
    if (terms.length > 1000) return terms.map(() => ({ kind: 'error' }));
    if (signal?.aborted) return terms.map(() => ({ kind: 'unavailable' }));
    const keys = terms.map(term =>
      term.length <= 300 ? englishLanguageProcessor.normalize(term) : null,
    );
    const unique = [...new Set(keys.filter((key): key is string => !!key))];
    const matches = new Map<string, DictionarySense[]>();
    const uncached: string[] = [];
    let resultBytes = 0;
    try {
      for (const key of unique) {
        const cached = cache.get(key);
        if (!cached) {
          uncached.push(key);
          continue;
        }
        cache.delete(key);
        cache.set(key, cached);
        matches.set(key, cached.senses);
        resultBytes += cached.bytes;
      }
      if (resultBytes > maxResultBytes)
        throw new Error('Dictionary result limit exceeded.');
      // Small batches also bound native result buffers for unusually long, multi-sense entries.
      for (let start = 0; start < uncached.length; start += 20) {
        if (signal?.aborted) return terms.map(() => ({ kind: 'unavailable' }));
        const chunk = uncached.slice(start, start + 20);
        const { rows } = await database.execute(
          `SELECT normalized_form, id, meaning, phonetic, part_of_speech, example FROM (SELECT form.normalized_form, sense.id, sense.meaning, sense.phonetic, sense.part_of_speech, sense.example, row_number() OVER (PARTITION BY form.normalized_form ORDER BY sense.id) AS position FROM dictionary_forms form JOIN dictionary_senses sense ON sense.entry_id = form.entry_id WHERE form.normalized_form IN (${chunk
            .map(() => '?')
            .join(', ')})) WHERE position <= 50 ORDER BY normalized_form, id`,
          chunk,
        );
        if (signal?.aborted) return terms.map(() => ({ kind: 'unavailable' }));
        for (const row of rows) {
          if (
            typeof row.normalized_form !== 'string' ||
            typeof row.id !== 'string' ||
            typeof row.meaning !== 'string' ||
            !row.meaning.trim() ||
            row.meaning.length > 2000
          )
            throw new Error('Invalid dictionary row.');
          const senses = matches.get(row.normalized_form) ?? [];
          const sense: DictionarySense = {
            id: row.id,
            meaning: row.meaning,
            source,
            phonetic:
              typeof row.phonetic === 'string' ? row.phonetic : undefined,
            partOfSpeech:
              typeof row.part_of_speech === 'string'
                ? row.part_of_speech
                : undefined,
            example: typeof row.example === 'string' ? row.example : undefined,
          };
          resultBytes += JSON.stringify(sense).length * 2;
          if (resultBytes > maxResultBytes)
            throw new Error('Dictionary result limit exceeded.');
          senses.push(sense);
          matches.set(row.normalized_form, senses);
        }
        for (const key of chunk) remember(key, matches.get(key) ?? []);
      }
      if (signal?.aborted) return terms.map(() => ({ kind: 'unavailable' }));
      const sizes = new Map(
        [...matches].map(([key, senses]) => [
          key,
          JSON.stringify(senses).length * 2,
        ]),
      );
      if (
        keys.reduce(
          (bytes, key) => bytes + (key ? sizes.get(key) ?? 0 : 0),
          0,
        ) > maxResultBytes
      )
        throw new Error('Dictionary output limit exceeded.');
      return keys.map(key => {
        if (key === null) return { kind: 'error' };
        const senses = matches.get(key);
        return senses?.length
          ? { kind: 'match', senses: senses.map(sense => ({ ...sense })) }
          : { kind: 'missing' };
      });
    } catch {
      return terms.map(() => ({
        kind: signal?.aborted ? 'unavailable' : 'error',
      }));
    }
  }
  return {
    batchLookup,
    async lookup(term, signal) {
      return (await batchLookup([term], signal))[0];
    },
  };
}
