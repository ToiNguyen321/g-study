import { AppState } from 'react-native';

import { offlineInference } from '../inference';

jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

describe('application inference lifecycle', () => {
  it('invalidates publication after a background/return cycle following native completion', async () => {
    const canPublish = offlineInference.publicationGuard();
    await expect(offlineInference.run(async () => 'audio')).resolves.toEqual({
      kind: 'completed',
      value: 'audio',
    });
    expect(canPublish()).toBe(true);

    const change = jest
      .mocked(AppState.addEventListener)
      .mock.calls.find(([event]) => event === 'change')?.[1];
    if (!change) throw new Error('Expected application lifecycle observer.');
    change('background');
    change('active');

    expect(canPublish()).toBe(false);
    expect(offlineInference.publicationGuard()()).toBe(true);
  });

  it('keeps the global lease while evicting the previous engine', async () => {
    let finishRelease!: () => void;
    let didStartRelease!: () => void;
    const started = new Promise<void>(resolve => {
      didStartRelease = resolve;
    });
    const release = jest.fn(
      () =>
        new Promise<void>(resolve => {
          finishRelease = resolve;
          didStartRelease();
        }),
    );
    const unregister = offlineInference.retain('old-engine', release);
    const work = jest.fn(async () => 'translated');
    const next = offlineInference.run(work, undefined, 'translation');
    try {
      await started;
      await expect(
        offlineInference.run(async () => 'competing'),
      ).resolves.toEqual({ kind: 'busy' });
      expect(work).not.toHaveBeenCalled();
      finishRelease();
      await expect(next).resolves.toEqual({
        kind: 'completed',
        value: 'translated',
      });
    } finally {
      finishRelease();
      await next;
      unregister();
    }
  });
});
