/** One foreground-only assessment. Monotonic time measures elapsed work; leaving invalidates synchronously. */
export type AssessmentSession = ReturnType<typeof createAssessmentSession>;
export function createAssessmentSession(
  monotonicNow: () => number = () => performance.now(),
) {
  const started = monotonicNow();
  let state: 'running' | 'invalidated' | 'submitted' = 'running';
  let finishedMs: number | null = null;
  return {
    isRunning: () => state === 'running',
    isInvalidated: () => state === 'invalidated',
    elapsedMs: () =>
      finishedMs ?? Math.max(0, Math.floor(monotonicNow() - started)),
    assertActive() {
      if (state !== 'running') throw new Error('assessmentInvalidated');
    },
    invalidate() {
      if (state === 'running') {
        finishedMs = Math.max(0, Math.floor(monotonicNow() - started));
        state = 'invalidated';
      }
    },
    complete() {
      if (state !== 'running') throw new Error('assessmentInvalidated');
      finishedMs = Math.max(0, Math.floor(monotonicNow() - started));
      state = 'submitted';
    },
  };
}
/** Display only; total minutes may exceed 59 because no time limit is imposed. */
export function formatAssessmentTime(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}
