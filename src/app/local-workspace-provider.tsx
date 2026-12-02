import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';

const LocalWorkspaceContext = createContext<LocalWorkspace | null>(null);

/** Reads the loaded local workspace within the ready application tree. */
export function useLocalWorkspace(): LocalWorkspace {
  const workspace = useContext(LocalWorkspaceContext);
  if (workspace === null) {
    throw new Error('LocalWorkspaceProvider is required.');
  }
  return workspace;
}

/** Waits for the local database and lets the user retry a failed startup. */
export function LocalWorkspaceProvider({
  initialize,
  renderFallback,
  children,
}: {
  initialize: () => Promise<ResultState<LocalWorkspace>>;
  renderFallback: (content: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ResultState<LocalWorkspace> | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    initialize().then(workspace => {
      if (!cancelled) {
        setResult(workspace);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialize, attempt]);

  if (result === null) {
    return renderFallback(
      <ScreenWrapper testID="local-app.screen.loading">
        <Loading />
      </ScreenWrapper>,
    );
  }
  if (result.kind === 'left') {
    return renderFallback(
      <ScreenWrapper testID="local-app.screen.error">
        <ErrorState
          titleKey="localApp.storageUnavailable"
          retryTestID="local-app.button.retry"
          onRetry={() => {
            setResult(null);
            setAttempt(current => current + 1);
          }}
        />
      </ScreenWrapper>,
    );
  }
  return (
    <LocalWorkspaceContext.Provider value={result.value}>
      {children}
    </LocalWorkspaceContext.Provider>
  );
}
