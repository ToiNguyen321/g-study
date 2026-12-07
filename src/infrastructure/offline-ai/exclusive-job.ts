export type OfflineJobResult<T> =
  | { kind: 'completed'; value: T }
  | { kind: 'busy' | 'canceled' };

/** Provides one lease and keeps it until the native operation settles, even after cancellation. */
export function createExclusiveOfflineJob(canStart: () => boolean) {
  let running: AbortController | undefined;
  let blocked = 0;
  let revision = 0;

  function cancel() {
    revision++;
    running?.abort();
  }

  return {
    cancel,
    /** Captures a guard for a later commit after native work has settled. */
    publicationGuard() {
      const captured = revision;
      return () => !blocked && revision === captured && canStart();
    },
    /** Invalidates active work and blocks new leases while a higher-priority flow owns the device. */
    suspend() {
      blocked++;
      cancel();
      let released = false;
      return () => {
        if (released) return;
        released = true;
        blocked--;
      };
    },
    async run<T>(
      work: (signal: AbortSignal) => Promise<T>,
      signal?: AbortSignal,
    ): Promise<OfflineJobResult<T>> {
      if (signal?.aborted || !canStart()) return { kind: 'canceled' };
      if (running || blocked) return { kind: 'busy' };
      const lease = new AbortController();
      running = lease;
      const abort = () => lease.abort();
      signal?.addEventListener('abort', abort, { once: true });
      try {
        const value = await work(lease.signal);
        return lease.signal.aborted
          ? { kind: 'canceled' }
          : { kind: 'completed', value };
      } catch (error) {
        if (lease.signal.aborted) return { kind: 'canceled' };
        throw error;
      } finally {
        signal?.removeEventListener('abort', abort);
        running = undefined;
      }
    },
  };
}
