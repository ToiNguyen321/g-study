type Cleanup = { run: () => Promise<void>; pending: Promise<boolean> };
const cleanups = new Set<Cleanup>();

function start(entry: Cleanup): Promise<boolean> {
  return Promise.resolve().then(entry.run).then(
    () => { cleanups.delete(entry); return true; },
    () => false,
  );
}

/** Starts cleanup immediately and retains failed work so a later profile switch can retry it. */
export function trackProfileCleanup(run: () => Promise<void>): void {
  const entry: Cleanup = { run, pending: Promise.resolve(false) };
  cleanups.add(entry);
  entry.pending = start(entry);
}

/** Waits for old sessions to stop; a repeated cleanup failure prevents a profile change. */
export async function drainProfileCleanups(): Promise<void> {
  while (cleanups.size) {
    const entries = [...cleanups];
    for (const entry of entries) {
      if (await entry.pending) continue;
      entry.pending = start(entry);
      if (!(await entry.pending)) throw new Error('A media session could not be stopped.');
    }
  }
}
