import { drainProfileCleanups, trackProfileCleanup } from '@/infrastructure/media/profile-cleanup';

test('a profile change waits for native recording teardown', async () => {
  let release: () => void = () => {};
  const cleanup = new Promise<void>(resolve => { release = resolve; });
  trackProfileCleanup(() => cleanup);
  let finished = false;
  const draining = drainProfileCleanups().then(() => { finished = true; });
  await Promise.resolve();
  expect(finished).toBe(false);
  release();
  await draining;
  expect(finished).toBe(true);
});

test('failed teardown is retried before allowing a profile change', async () => {
  const stop = jest.fn().mockRejectedValueOnce(new Error('native failure')).mockResolvedValue(undefined);
  trackProfileCleanup(stop);
  await drainProfileCleanups();
  expect(stop).toHaveBeenCalledTimes(2);
});
