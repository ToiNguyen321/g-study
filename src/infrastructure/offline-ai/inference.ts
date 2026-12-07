import { AppState } from 'react-native';

import { createExclusiveOfflineJob } from './exclusive-job';

const lease = createExclusiveOfflineJob(() => {
  const state = AppState.currentState;
  return state == null || state === 'active';
});

// This coordinator lives for the application lifetime. Keep the fence subscribed
// between inference and async file/DB publication, including a background/return
// cycle after the native lease has already settled. No model is opened here.
AppState.addEventListener('change', next => {
  if (next !== 'active') lease.cancel();
});
AppState.addEventListener('memoryWarning', lease.cancel);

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
      const previous = resident;
      if (previous && previous.owner !== owner) await previous.release();
      if (activeSignal.aborted) throw new Error('Offline inference canceled.');
      return work(activeSignal);
    }, signal);
  },
};
