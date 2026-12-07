import { createExclusiveOfflineJob } from '../exclusive-job';

test('cancel fences the result but holds the lease until uninterruptible work settles', async () => {
  const jobs = createExclusiveOfflineJob(() => true);
  const controller = new AbortController();
  let complete!: (value: string) => void;
  const first = jobs.run(
    () =>
      new Promise<string>(resolve => {
        complete = resolve;
      }),
    controller.signal,
  );

  controller.abort();
  const next = jest.fn(async () => 'next');
  await expect(jobs.run(next)).resolves.toEqual({ kind: 'busy' });
  expect(next).not.toHaveBeenCalled();
  complete('stale');
  await expect(first).resolves.toEqual({ kind: 'canceled' });
  await expect(jobs.run(next)).resolves.toEqual({
    kind: 'completed',
    value: 'next',
  });
});

test('recording and restore holds compose and fence already produced values', async () => {
  const jobs = createExclusiveOfflineJob(() => true);
  const canPublish = jobs.publicationGuard();
  const endRecording = jobs.suspend();
  const endRestore = jobs.suspend();
  const work = jest.fn(async () => 'done');

  endRecording();
  endRecording();
  expect(canPublish()).toBe(false);
  await expect(jobs.run(work)).resolves.toEqual({ kind: 'busy' });

  endRestore();
  expect(canPublish()).toBe(false);
  expect(jobs.publicationGuard()()).toBe(true);
  await expect(jobs.run(work)).resolves.toEqual({
    kind: 'completed',
    value: 'done',
  });
});

test('background work never enters the native boundary', async () => {
  const jobs = createExclusiveOfflineJob(() => false);
  const work = jest.fn(async () => 'not reached');
  await expect(jobs.run(work)).resolves.toEqual({ kind: 'canceled' });
  expect(work).not.toHaveBeenCalled();
});
