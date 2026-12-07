import { resolveOfflineCapability } from '../capability';

test('keeps approval, system support, model presence and work state independent', () => {
  const ready = {
    enabledInBuild: true,
    supportedOnDevice: true,
    resource: 'ready',
  } as const;
  expect(resolveOfflineCapability(ready).canInfer).toBe(true);
  expect(
    resolveOfflineCapability({ ...ready, enabledInBuild: false }).visible,
  ).toBe(false);
  expect(
    resolveOfflineCapability({ ...ready, supportedOnDevice: false }).canInfer,
  ).toBe(false);
  expect(
    resolveOfflineCapability({ ...ready, resource: 'corrupt' }).canInfer,
  ).toBe(false);
  expect(
    resolveOfflineCapability({ ...ready, operation: 'removing' }).canInfer,
  ).toBe(false);
  expect(
    resolveOfflineCapability({ ...ready, operation: 'error' }).canInfer,
  ).toBe(true);
});
