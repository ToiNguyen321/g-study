import { useCallback, useEffect, useRef, useState } from 'react';
import { localApp } from '@/di/local-app';
import type { DictionarySense } from '@/domain/services/offline-dictionary';
import { rankDictionaryCandidates } from '@/domain/use-cases/offline-language/baseline';

/** Explicit offline lookup only. Term/profile/context changes cancel stale suggestions.
 * Supply contextKey when equal text can refer to different Reader selections.
 */
export function useDictionaryLookup(
  term: string,
  profileId: string,
  contextKey = '',
  context = '',
) {
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<{
    term: string;
    profileId: string;
    contextKey: string;
    context: string;
    contextual: boolean;
    fullNotInstalled: boolean;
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
  }, [term, profileId, contextKey, context, invalidate]);
  const contextualAvailable = !!context.trim() && context.length <= 2000;
  async function lookup(orderByContext = false) {
    if (controller.current) return;
    const id = ++request.current;
    const current = new AbortController();
    controller.current = current;
    setBusy(true);
    setError(false);
    setResult(null);
    try {
      const manager = await localApp.offlineDictionary();
      const dictionary = await manager.lookup();
      const value = await dictionary.lookup(term, current.signal);
      if (id !== request.current || current.signal.aborted) return;
      // A no-match in Basic can suggest the larger pack, without claiming that
      // Full contains this word. An installed but unusable Full needs recovery,
      // not another download prompt. Check metadata only after a genuine miss.
      const fullNotInstalled =
        value.kind === 'missing' && (await manager.installed()) === null;
      if (id !== request.current || current.signal.aborted) return;
      if (value.kind === 'match' || value.kind === 'missing')
        setResult({
          term,
          profileId,
          contextKey,
          context,
          contextual: orderByContext && contextualAvailable,
          fullNotInstalled,
          senses:
            value.kind === 'match'
              ? orderByContext && contextualAvailable
                ? rankDictionaryCandidates(context, value.senses)
                : value.senses
              : [],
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
  const currentResult =
    result?.term === term &&
    result.profileId === profileId &&
    result.contextKey === contextKey &&
    result.context === context
      ? result
      : null;
  return {
    ready,
    busy,
    error,
    senses: currentResult?.senses ?? null,
    suggestFullDownload: currentResult?.fullNotInstalled ?? false,
    lookup,
    contextualAvailable,
    contextual: currentResult?.contextual ?? false,
    lookupByContext: () => lookup(true),
    clear,
  };
}
