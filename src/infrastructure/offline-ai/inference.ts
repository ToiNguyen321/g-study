import { AppState } from 'react-native';

import { createExclusiveOfflineJob } from './exclusive-job';

const lease = createExclusiveOfflineJob(() => {
  const state = AppState.currentState;
  return state == null || state === 'active';
});

let resident: { owner: string; release: () => Promise<void> } | undefined;

/** Shares one inference slot across adapters. Cached playback never takes this lease. */
export const offlineInference = {
  cancel: lease.cancel,
  suspend: lease.suspend,
  publicationGuard: lease.publicationGuard,
  /** Gives an idle engine an eviction hook before inference starts in another engine. */
  retain(owner: string, release: () => Promise<void>) {
    const registration = { owner, release };
    resident = registration;
    return () => {
      if (resident === registration) resident = undefined;
    };
  },
  run<T>(
    work: (signal: AbortSignal) => Promise<T>,
    signal?: AbortSignal,
    owner?: string,
  ) {
    return lease.run(async activeSignal => {
      const state = AppState.addEventListener('change', next => {
        if (next !== 'active') lease.cancel();
      });
      const memory = AppState.addEventListener('memoryWarning', lease.cancel);
      try {
        const previous = resident;
        if (previous && previous.owner !== owner) await previous.release();
        if (activeSignal.aborted)
          throw new Error('Offline inference canceled.');
        return await work(activeSignal);
      } finally {
        state.remove();
        memory.remove();
      }
    }, signal);
  },
};
