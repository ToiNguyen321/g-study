import { createReviewActivity } from '../review-activity';
const progress = {
  sessionId: 'session',
  reviewed: 1,
  total: 3,
  vietnamese: true,
  active: true,
};
describe('review activity boundary', () => {
  it('ends after an in-flight start, without racing or losing cleanup', async () => {
    let release!: (value: string) => void;
    const sync = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<string>(resolve => {
            release = resolve;
          }),
      )
      .mockResolvedValue('ended');
    const activity = createReviewActivity(sync);
    const start = activity.update(progress);
    const end = activity.update({ ...progress, active: false });
    await Promise.resolve();
    expect(sync).toHaveBeenCalledTimes(1);
    release('started');
    expect(await start).toBe('started');
    expect(await end).toBe('ended');
    expect(JSON.parse(sync.mock.calls[1][0])).toEqual({
      ...progress,
      active: false,
    });
  });
  it('recovers after a native failure and supports old binaries', async () => {
    const sync = jest
      .fn()
      .mockRejectedValueOnce(new Error('disabled'))
      .mockResolvedValue('updated');
    const activity = createReviewActivity(sync);
    expect(await activity.update(progress)).toBe('unavailable');
    expect(await activity.update(progress)).toBe('updated');
    expect(await createReviewActivity(undefined).update(progress)).toBe(
      'unsupported',
    );
  });
});
