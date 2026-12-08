import { createPronunciationModels } from '../pronunciation-models';

const mockInstaller = jest.fn();
jest.mock('@/specs/NativeGStudyPronunciation', () => ({
  status: async () => JSON.stringify({ supported: false }),
}));
jest.mock('../native-model-pack', () => ({
  createNativeModelPackInstaller: (...args: unknown[]) =>
    mockInstaller(...args),
}));

beforeEach(() => mockInstaller.mockReset());

test('resource setup retries after transient storage failure instead of retaining a rejected service', async () => {
  mockInstaller
    .mockRejectedValueOnce(new Error('QA storage unavailable'))
    .mockResolvedValue(null);
  const models = createPronunciationModels([], false);
  await expect(models.status()).rejects.toThrow('QA storage unavailable');
  await expect(models.status()).resolves.toMatchObject({
    resource: 'preparing',
  });
  expect(mockInstaller).toHaveBeenCalledTimes(2);
  expect(models.runtime.available).toBe(false);
});

test('simultaneous status reads share one pending initialization and can retry after its failure', async () => {
  let rejectSetup!: (error: Error) => void;
  mockInstaller.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectSetup = reject;
      }),
  );
  const models = createPronunciationModels([], false);
  const first = models.status();
  const second = models.status();
  // Attach rejection handlers before completing the deferred native boundary.
  const results = Promise.allSettled([first, second]);
  rejectSetup(new Error('QA storage unavailable'));
  expect((await results).map(result => result.status)).toEqual([
    'rejected',
    'rejected',
  ]);
  mockInstaller.mockResolvedValue(null);
  await expect(models.status()).resolves.toMatchObject({
    resource: 'preparing',
  });
  expect(mockInstaller).toHaveBeenCalledTimes(2);
});

test('published packs enable QA explicitly while unapproved release scoring stays disabled', () => {
  const pack =
    require('../pronunciation-catalog.json') as import('../model-pack').PinnedModelPack;
  const release = createPronunciationModels([pack], false);
  const qa = createPronunciationModels([pack], false, true);
  expect(release.preparing).toBe(false);
  expect(release.runtime.available).toBe(false);
  expect(release.qaPreview).toBe(false);
  expect(qa.runtime.available).toBe(true);
  expect(qa.qaPreview).toBe(true);
  expect(qa.downloadBytes).toBe(
    pack.files.reduce((sum, file) => sum + file.bytes, 0),
  );
  expect(mockInstaller).not.toHaveBeenCalled();
});
