import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, RefObject, SetStateAction } from 'react';
import { localApp } from '@/di/local-app';
import type { ImportItem } from '@/domain/use-cases/vocabulary/import-parser';
import type { DictionarySense } from '@/domain/services/offline-dictionary';

/** Optional dictionary lookup fills only absent fields; unavailable packs never block manual import. */
export function useImportDictionary(
  items: ImportItem[] | null,
  setItems: Dispatch<SetStateAction<ImportItem[] | null>>,
  setBusy: Dispatch<SetStateAction<boolean>>,
  setError: Dispatch<SetStateAction<boolean>>,
  inFlight: RefObject<boolean>,
) {
  const controller = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const [dictionaryReady, setDictionaryReady] = useState(false);
  const [ambiguous, setAmbiguous] = useState<
    Map<number, { term: string; senses: DictionarySense[] }>
  >(new Map());
  const clearSuggestions = useCallback(() => setAmbiguous(new Map()), []);
  useEffect(() => {
    let active = true;
    localApp
      .offlineDictionary()
      .then(async manager => {
        const ready = await manager.isReady();
        if (active) setDictionaryReady(ready);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  async function suggestMissing() {
    if (!items || inFlight.current) return;
    inFlight.current = true;
    const operation = new AbortController();
    controller.current = operation;
    const original = items;
    setBusy(true);
    try {
      const manager = await localApp.offlineDictionary();
      const dictionary = await manager.lookup();
      const indices = original
        .map((item, index) => ({ item, index }))
        .filter(row => !row.item.meaning.trim());
      const results = await dictionary.batchLookup(
        indices.map(row => row.item.term),
        operation.signal,
      );
      if (!mounted.current || operation.signal.aborted) return;
      setAmbiguous(
        new Map(
          indices.flatMap((row, position) => {
            const result = results[position];
            return result?.kind === 'match' && result.senses.length > 1
              ? [
                  [
                    row.index,
                    { term: row.item.term, senses: result.senses },
                  ] as const,
                ]
              : [];
          }),
        ),
      );
      const byIndex = new Map(
        indices.map((row, position) => [
          row.index,
          { term: row.item.term, result: results[position] },
        ]),
      );
      setItems(
        current =>
          current?.map((item, index) => {
            const pending = byIndex.get(index);
            const result =
              pending?.term === item.term ? pending.result : undefined;
            if (
              item.meaning.trim() ||
              result?.kind !== 'match' ||
              result.senses.length !== 1
            )
              return item;
            const sense = result.senses[0];
            return {
              ...item,
              meaning: sense.meaning,
              phonetic: item.phonetic || sense.phonetic,
              partOfSpeech: item.partOfSpeech || sense.partOfSpeech,
              example: item.example || sense.example,
              sourceAttribution: sense.source,
            };
          }) ?? null,
      );
    } catch {
      if (mounted.current) setError(true);
    } finally {
      controller.current = null;
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return { dictionaryReady, ambiguous, clearSuggestions, suggestMissing };
}
