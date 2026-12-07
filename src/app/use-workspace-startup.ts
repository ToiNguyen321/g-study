import { useCallback, useEffect, useRef, useState } from 'react';
import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { classifyStartupError } from './startup-error';

type WorkspaceResult = ResultState<LocalWorkspace>;
export const startupRetryLimit = 3;
/** Coalesces bootstrap/reload/retry, catches rejected boundaries and keeps the last usable workspace on refresh errors.
 * Manual retries are bounded, never automatic. A stale/unmounted request cannot replace a newer workspace.
 */
export function useWorkspaceStartup(
  initialize: () => Promise<WorkspaceResult>,
) {
  const [workspace, setWorkspace] = useState<LocalWorkspace | null>(null);
  const [error, setError] = useState<unknown | null>(null);
  const [loading, setLoading] = useState(true);
  const [retries, setRetries] = useState(0);
  const pending = useRef<Promise<WorkspaceResult> | null>(null);
  const mounted = useRef(false);
  const generation = useRef(0);
  const retryCount = useRef(0);
  const run = useCallback(() => {
    if (pending.current) return pending.current;
    const token = generation.current;
    setLoading(true);
    const task = (async (): Promise<WorkspaceResult> => {
      let next: WorkspaceResult;
      try {
        next = await initialize();
      } catch (cause) {
        next = { kind: 'left', error: { code: 'storage', cause } };
      }
      if (mounted.current && token === generation.current) {
        if (next.kind === 'right') {
          setWorkspace(next.value);
          setError(null);
          retryCount.current = 0;
          setRetries(0);
        } else
          setError(
            next.error.cause ??
              new Error('Local workspace could not be loaded.'),
          );
      }
      return next;
    })().finally(() => {
      if (pending.current === task) pending.current = null;
      if (mounted.current && token === generation.current) setLoading(false);
    });
    pending.current = task;
    return task;
  }, [initialize]);
  useEffect(() => {
    mounted.current = true;
    const token = ++generation.current;
    pending.current = null;
    retryCount.current = 0;
    setRetries(0);
    void run();
    return () => {
      mounted.current = false;
      generation.current = token + 1;
    };
  }, [run]);
  const issue = error !== null ? classifyStartupError(error) : null;
  const canRetry =
    !loading && !!issue?.retryable && retries < startupRetryLimit;
  const retry = () => {
    if (
      pending.current ||
      !issue?.retryable ||
      retryCount.current >= startupRetryLimit
    )
      return;
    retryCount.current++;
    setRetries(retryCount.current);
    void run();
  };
  const updateLanguageProfile = useCallback(
    (profile: LocalWorkspace['languageProfile']) => {
      setWorkspace(current =>
        current && current.profile.id === profile.ownerId
          ? { ...current, languageProfile: profile }
          : current,
      );
    },
    [],
  );
  return {
    workspace,
    error,
    issue,
    loading,
    retries,
    canRetry,
    retry,
    reload: run,
    updateLanguageProfile,
  };
}
