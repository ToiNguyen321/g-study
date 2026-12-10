import type { MaterialScope } from '@/domain/entities/material/material';
const listeners = new Set<(scope: MaterialScope) => void>();
/** Commit-only invalidation signal. Contains no learning content and never counts an event as learning. */
export function notifyStudyProgress(scope: MaterialScope) {
  listeners.forEach(listener => listener(scope));
}
/** Consumers re-read the owner repository; this bus stores no statistics or progress. */
export function subscribeStudyProgress(
  listener: (scope: MaterialScope) => void,
) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
