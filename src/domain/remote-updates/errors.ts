/** Native adapters expose stable network codes; integrity/schema/storage failures must not be mislabeled as connectivity. */
export function isRemoteNetworkFailure(error: unknown): boolean {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    (error.code === 'network' || error.code === 'timeout')
  );
}
