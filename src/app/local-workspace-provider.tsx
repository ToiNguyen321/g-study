import { UserDataDeletionStatus } from '@/presentation/features/user-data-deletion/status';
import { View } from 'react-native';
import {
  useWorkspaceStartup,
  startupRetryLimit,
} from './use-workspace-startup';
import { styles } from './styles';
import { ThemedSafeAreaView } from '@/presentation/components/themed-safe-area-view';
import {
  createContext,
  useContext,
  useRef,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import type { ResultState } from '@/core/result-state';
import type { LocalWorkspace } from '@/domain/entities/local-profile/local-workspace';
import { Block } from '@/presentation/components/block';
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

/** Bootstrap alone may need a blocking fallback. A failed reload retains the last hydrated workspace. */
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
  const model = useWorkspaceStartup(initialize);
  const [showHelp, setShowHelp] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryFailure, setRecoveryFailure] = useState<unknown | null>(null);
  const recoveryPending = useRef(false);
  const recoveryAttempts = useRef(0);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const actions = useMemo(
    () => ({
      updateLanguageProfile: model.updateLanguageProfile,
      reloadWorkspace: model.reload,
    }),
    [model.updateLanguageProfile, model.reload],
  );
  async function recover() {
    if (
      !recoverInvalidWorkspace ||
      recoveryPending.current ||
      recoveryAttempts.current >= startupRetryLimit
    )
      return;
    recoveryPending.current = true;
    recoveryAttempts.current++;
    setRecovering(true);
    setRecoveryFailure(null);
    try {
      const next = await recoverInvalidWorkspace();
      if (next.kind === 'left') {
        if (mounted.current)
          setRecoveryFailure(
            next.error.cause ?? new Error('Workspace recovery failed.'),
          );
      } else await model.reload();
    } catch (cause) {
      if (mounted.current)
        setRecoveryFailure(cause ?? new Error('Workspace recovery failed.'));
    } finally {
      recoveryPending.current = false;
      if (mounted.current) setRecovering(false);
    }
  }
  const descriptionKey =
    model.retries >= startupRetryLimit && !model.loading
      ? 'startup.retryLimit'
      : model.issue?.kind === 'schema'
      ? 'startup.schemaDescription'
      : model.issue?.kind === 'native'
      ? 'startup.nativeDescription'
      : 'startup.storageDescription';
  const helpAction = {
    labelKey: showHelp
      ? ('startup.hideHelp' as const)
      : ('startup.help' as const),
    onPress: () => setShowHelp(v => !v),
    testID: 'local-app.button.help',
  };
  const errorContent = (
    <Block gap="md">
      <ErrorState
        titleKey="localApp.storageUnavailable"
        descriptionKey={descriptionKey}
        onRetry={model.issue?.retryable ? model.retry : undefined}
        retrying={model.loading}
        retryDisabled={!model.canRetry}
        retryTestID="local-app.button.retry"
        secondaryAction={helpAction}
        testID="local-app.error"
      />
      {showHelp && <Text t18n="startup.helpDescription" tone="secondary" />}
    </Block>
  );
  if (!model.workspace) {
    if (model.issue?.kind === 'deletion') {
      return renderFallback(
        <UserDataDeletionStatus
          failed={!model.loading}
          retryDisabled={!model.loading && !model.canRetry}
          onRetry={model.retry}
        />,
      );
    }
    if (model.error === null)
      return renderFallback(
        <ScreenWrapper testID="local-app.screen.loading">
          <Loading labelKey="startup.loading" variant="skeleton" />
        </ScreenWrapper>,
      );
    const invalidProfile =
      model.issue?.kind === 'profile' && recoverInvalidWorkspace;
    return renderFallback(
      <ScreenWrapper scroll testID="local-app.screen.error">
        {invalidProfile ? (
          <Block gap="md">
            <ErrorState
              titleKey="onboarding.unsupported"
              descriptionKey={
                recoveryAttempts.current >= startupRetryLimit && !recovering
                  ? 'startup.retryLimit'
                  : recoveryFailure !== null
                  ? 'onboarding.recoveryError'
                  : 'onboarding.recoveryDescription'
              }
              primaryAction={{
                labelKey: 'onboarding.recovery',
                onPress: () => {
                  void recover();
                },
                loading: recovering,
                disabled: recoveryAttempts.current >= startupRetryLimit,
                testID: 'local-app.button.recover',
              }}
              secondaryAction={helpAction}
            />
            {showHelp && (
              <Text t18n="startup.helpDescription" tone="secondary" />
            )}
          </Block>
        ) : (
          errorContent
        )}
      </ScreenWrapper>,
    );
  }
  return (
    <LocalWorkspaceContext.Provider value={model.workspace}>
      <WorkspaceActionsContext.Provider value={actions}>
        <View style={styles.fill}>
          <View style={styles.fill}>{children}</View>
          {model.error !== null && (
            <ThemedSafeAreaView edges={['left', 'right', 'bottom']}>
              <View style={styles.banner}>
                <ErrorState
                  variant="banner"
                  titleKey="startup.cachedTitle"
                  descriptionKey={
                    model.retries >= startupRetryLimit && !model.loading
                      ? 'startup.retryLimit'
                      : model.issue?.retryable
                      ? 'startup.cachedDescription'
                      : descriptionKey
                  }
                  onRetry={model.issue?.retryable ? model.retry : undefined}
                  retrying={model.loading}
                  retryDisabled={!model.canRetry}
                  retryTestID="local-app.button.retry"
                  testID="local-app.cachedError"
                  secondaryAction={helpAction}
                />
                {showHelp && (
                  <Text t18n="startup.helpDescription" tone="secondary" />
                )}
              </View>
            </ThemedSafeAreaView>
          )}
        </View>
      </WorkspaceActionsContext.Provider>
    </LocalWorkspaceContext.Provider>
  );
}
