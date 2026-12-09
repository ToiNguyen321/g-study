import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { localApp } from '@/di/local-app';
import { studyActivity } from '@/di/study-activity';
import { UserDataDeletionStatus } from '@/presentation/features/user-data-deletion/status';

const DeletionContext = createContext<(() => void) | null>(null);

/** Request only after explicit confirmation. The provider unmounts all learner producers before starting irreversible I/O. */
export function useUserDataDeletion() {
  const request = useContext(DeletionContext);
  if (!request) throw new Error('UserDataDeletionProvider is required.');
  return request;
}

/** Owns reset lifecycle independently of navigation/workspace. A partial deletion stays blocked until cleanup succeeds, including retry. */
export function UserDataDeletionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [state, setState] = useState<'ready' | 'running' | 'failed'>('ready');
  const [generation, setGeneration] = useState(0);
  const requested = useRef(false);
  useEffect(() => {
    if (state !== 'running') return;
    let alive = true;
    (async () => {
      try {
        await studyActivity.suspend();
        await localApp.deleteUserData();
        if (alive) {
          requested.current = false;
          setGeneration(value => value + 1);
          setState('ready');
        }
      } catch {
        if (alive) setState('failed');
      }
    })();
    return () => {
      alive = false;
    };
  }, [state]);
  if (state !== 'ready') {
    return (
      <UserDataDeletionStatus
        failed={state === 'failed'}
        onRetry={() => setState('running')}
      />
    );
  }
  return (
    <DeletionContext.Provider
      key={generation}
      value={() => {
        if (requested.current) return;
        requested.current = true;
        setState('running');
      }}
    >
      {children}
    </DeletionContext.Provider>
  );
}
