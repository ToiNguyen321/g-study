export type OfflineResourceState = 'missing' | 'ready' | 'corrupt';

export type OfflineOperation =
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'busy'
  | 'canceled'
  | 'error'
  | 'removing';

export type OfflineCapability = {
  enabledInBuild: boolean;
  supportedOnDevice: boolean;
  resource: OfflineResourceState;
  operation?: OfflineOperation;
};

/** Keeps build, device, installed resource and outstanding work independently observable. */
export function resolveOfflineCapability(capability: OfflineCapability) {
  const { enabledInBuild, supportedOnDevice, resource, operation } = capability;
  const available = enabledInBuild && supportedOnDevice;
  return {
    ...capability,
    visible: enabledInBuild,
    canInfer:
      available &&
      resource === 'ready' &&
      (operation === undefined ||
        operation === 'error' ||
        operation === 'canceled'),
  };
}
