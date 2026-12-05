import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';

type WorkspaceActions = {
  publishWorkspace: (workspace: LocalWorkspace) => void;
  updateLanguageProfile: (
    languageProfile: LocalWorkspace['languageProfile'],
  ) => void;
  reloadWorkspace: () => Promise<ResultState<LocalWorkspace>>;
};

const LocalWorkspaceContext = createContext<LocalWorkspace | null>(null);
const WorkspaceActionsContext = createContext<WorkspaceActions>({
  publishWorkspace: () => {},
  updateLanguageProfile: () => {},
  reloadWorkspace: async () => ({
    kind: 'left',
    error: { code: 'storage', cause: new Error('Workspace unavailable.') },
  }),
});

/** Reads the loaded local workspace within the ready application tree. */
export function useLocalWorkspace(): LocalWorkspace {
  const workspace = useContext(LocalWorkspaceContext);
  if (workspace === null) {
    throw new Error('LocalWorkspaceProvider is required.');
  }
  return workspace;
}

/** Reads the loaded local workspace if mounted inside LocalWorkspaceProvider. */
export function useOptionalLocalWorkspace(): LocalWorkspace | null {
  return useContext(LocalWorkspaceContext);
}

/** Exposes workspace mutation/reload actions for settings and backup restore. */
export function useLocalWorkspaceActions(): WorkspaceActions {
  return useContext(WorkspaceActionsContext);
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

  const updateLanguageProfile = useCallback(
    (languageProfile: LocalWorkspace['languageProfile']) => {
      setResult(current =>
        current?.kind === 'right' &&
        current.value.languageProfile.id === languageProfile.id &&
        current.value.profile.id === languageProfile.ownerId &&
        languageProfile.revision >= current.value.languageProfile.revision
          ? {
              kind: 'right',
              value: { ...current.value, languageProfile },
            }
          : current,
      );
    },
    [],
  );

  const reloadWorkspace = useCallback(async () => {
    const next = await initialize();
    if (next.kind === 'right') {
      setResult(next);
    }
    return next;
  }, [initialize]);

  const actions = useMemo(
    () => ({
      updateLanguageProfile,
      reloadWorkspace,
      publishWorkspace: (workspace: LocalWorkspace) =>
        setResult(current =>
          current?.kind === 'right' &&
          current.value.profile.id === workspace.profile.id &&
          current.value.settings.revision > workspace.settings.revision
            ? current
            : { kind: 'right', value: workspace },
        ),
    }),
    [updateLanguageProfile, reloadWorkspace],
  );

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
      <WorkspaceActionsContext.Provider value={actions}>
        {children}
      </WorkspaceActionsContext.Provider>
    </LocalWorkspaceContext.Provider>
  );
}
