import { useCallback, useEffect, useRef, useState } from 'react';
import { localApp } from '@/di/local-app';
import type { DictionarySense } from '@/domain/services/offline-dictionary';

/** Explicit offline lookup only. Term/profile/context changes cancel stale suggestions.
 * Supply contextKey when equal text can refer to different Reader selections.
 */
export function useDictionaryLookup(
  term: string,
  profileId: string,
  contextKey = '',
) {
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{
    term: string;
    profileId: string;
    contextKey: string;
    senses: DictionarySense[];
  } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    let active = true;
    localApp
      .offlineDictionary()
      .then(manager => manager.isReady())
      .then(value => {
        if (active) setReady(value);
      })
      .catch(() => {
        if (active) setReady(false);
      });
    return () => {
      active = false;
    };
  }, []);
  const invalidate = useCallback(() => {
    request.current += 1;
    controller.current?.abort();
    controller.current = null;
  }, []);
  useEffect(() => {
    invalidate();
    setResult(null);
    setError(false);
    setBusy(false);
    return invalidate;
  }, [term, profileId, contextKey, invalidate]);
  async function lookup() {
    if (controller.current) return;
    const id = ++request.current;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setError(false);
    setResult(null);
    try {
      const dictionary = await (await localApp.offlineDictionary()).lookup();
      const value = await dictionary.lookup(term, current.signal);
      if (id !== request.current || current.signal.aborted) return;
      if (value.kind === 'match' || value.kind === 'missing')
        setResult({
          term,
          profileId,
          contextKey,
          senses: value.kind === 'match' ? value.senses : [],
        });
      else setError(true);
    } catch {
      if (id === request.current) setError(true);
    } finally {
      if (id === request.current) {
        controller.current = null;
        setBusy(false);
      }
    }
  }
  const clear = useCallback(() => setResult(null), []);
  return {
    ready,
    busy,
    error,
    senses:
      result?.term === term &&
      result.profileId === profileId &&
      result.contextKey === contextKey
        ? result.senses
        : null,
    lookup,
    clear,
  };
}
