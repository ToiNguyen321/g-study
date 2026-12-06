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
import { InvalidActiveProfileError } from '@/domain/entities/local-profile/local-workspace';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { Block } from '@/presentation/components/block';
import { Button } from '@/presentation/components/button';
import { Text } from '@/presentation/components/text';
import { ErrorState } from '@/presentation/components/error-state';
import { Loading } from '@/presentation/components/loading';
import { ScreenWrapper } from '@/presentation/components/screen-wrapper';

type WorkspaceActions = {
  updateLanguageProfile: (
    languageProfile: LocalWorkspace['languageProfile'],
  ) => void;
  reloadWorkspace: () => Promise<ResultState<LocalWorkspace>>;
};

const LocalWorkspaceContext = createContext<LocalWorkspace | null>(null);
const WorkspaceActionsContext = createContext<WorkspaceActions>({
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
  recoverInvalidWorkspace,
  renderFallback,
  children,
}: {
  initialize: () => Promise<ResultState<LocalWorkspace>>;
  recoverInvalidWorkspace?: () => Promise<ResultState<void>>;
  renderFallback: (content: ReactNode) => ReactNode;
  children: ReactNode;
}) {
  const [attempt, setAttempt] = useState(0);
  const [recovering, setRecovering] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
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
        current?.kind === 'right'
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
    () => ({ updateLanguageProfile, reloadWorkspace }),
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
    const invalidProfile =
      result.error.cause instanceof InvalidActiveProfileError;
    return renderFallback(
      <ScreenWrapper testID="local-app.screen.error">
        {invalidProfile && recoverInvalidWorkspace ? (
          <Block gap="md">
            <Text t18n="onboarding.unsupported" />
            <Text t18n="onboarding.recoveryDescription" tone="secondary" />
            {recoveryFailed && (
              <Text t18n="onboarding.recoveryError" tone="error" />
            )}
            <Button
              t18n="onboarding.recovery"
              loading={recovering}
              onPress={() => {
                if (recovering) return;
                setRecovering(true);
                recoverInvalidWorkspace().then(next => {
                  setRecovering(false);
                  if (next.kind === 'right') {
                    setRecoveryFailed(false);
                    setResult(null);
                    setAttempt(value => value + 1);
                  } else setRecoveryFailed(true);
                });
              }}
            />
          </Block>
        ) : (
          <ErrorState
            titleKey="localApp.storageUnavailable"
            retryTestID="local-app.button.retry"
            onRetry={() => {
              setResult(null);
              setAttempt(current => current + 1);
            }}
          />
        )}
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
