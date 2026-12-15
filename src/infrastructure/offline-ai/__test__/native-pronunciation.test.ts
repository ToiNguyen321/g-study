import { createNativePronunciation } from '../native-pronunciation';
import type nativePronunciation from '@/specs/NativeGStudyPronunciation';

const engineVersion = 'pronunciada-6e276865024c25e59ea7bd1f4ccf5369aa074fb1';
function bridge(): NonNullable<typeof nativePronunciation> {
  return {
    status: async () => JSON.stringify({ supported: true, engineVersion }),
    score: jest.fn(),
    close: jest.fn(async () => {}),
    readFrontend: jest.fn(),
    validatePack: jest.fn(async () => {}),
    createJobId: async () => '00000000-0000-4000-8000-000000000001',
  };
}
test('an installed native bridge without a published pack stays gated and does not infer', async () => {
  const native = bridge();
  const service = createNativePronunciation(native, null, true);
  expect(service.runtime.available).toBe(false);
  expect(await service.runtime.status()).toMatchObject({
    kind: 'right',
    value: { supported: false, resource: 'preparing' },
  });
  expect(native.score).not.toHaveBeenCalled();
  expect(native.readFrontend).not.toHaveBeenCalled();
  expect(await service.createJobId()).toMatch(/^[a-f0-9-]{36}$/);
});
test('malformed native job IDs are refused before any persistence', async () => {
  const native = bridge();
  native.createJobId = async () => 'not-a-uuid';
  await expect(
    createNativePronunciation(native, null).createJobId(),
  ).rejects.toMatchObject({ code: 'invalidResult' });
});

test('rejects a stale native binary before reading model resources', async () => {
  const native = bridge();
  native.status = async () =>
    JSON.stringify({
      supported: true,
      engineVersion: 'pronunciada-255fe7a5da6903eae9f94d690fcc77e9d1125cb7',
    });
  const service = createNativePronunciation(native, null, true);
  expect(await service.resourceStatus()).toMatchObject({
    supported: false,
    engineVersion,
  });
  expect(native.score).not.toHaveBeenCalled();
});
