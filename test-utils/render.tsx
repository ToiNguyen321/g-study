import type { ReactElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { ReactTestInstance } from 'react-test-renderer';

/** Mounts a test tree and registers cleanup with Jest. */
export async function render(element: ReactElement) {
  let renderer: ReturnType<typeof create> | undefined;
  await act(async () => {
    renderer = create(element);
  });
  if (renderer === undefined) {
    throw new Error('Expected a mounted React test tree.');
  }
  mounted.add(renderer);
  return renderer.root;
}

const mounted = new Set<ReturnType<typeof create>>();

/** Ends a mounted app process explicitly so restart tests cannot accidentally reuse its in-memory stores. */
export async function unmount(root: ReactTestInstance) {
  const renderer = [...mounted].find(item => item.root === root);
  if (!renderer) throw new Error('Expected a mounted test tree.');
  await act(() => renderer.unmount());
  mounted.delete(renderer);
}

afterEach(async () => {
  for (const renderer of mounted) {
    await act(() => renderer.unmount());
  }
  mounted.clear();
});

/** Finds native nodes by their forwarded test ID. */
export function findNative(root: ReactTestInstance, testID: string) {
  return root.findAll(
    node => typeof node.type === 'string' && node.props.testID === testID,
  );
}

/** Queries rendered native nodes by accessibility role. */
export function findByRole(root: ReactTestInstance, role: string) {
  return root.findAll(
    node =>
      typeof node.type === 'string' && node.props.accessibilityRole === role,
  );
}

/** Dispatches the native accessibility activation handled by Pressability. */
export async function press(node: ReactTestInstance) {
  await act(async () => {
    node.props.onClick({ currentTarget: 1, target: 1, nativeEvent: {} });
  });
}

/** Explicitly leaves first-run onboarding when a flow starts in the study tabs. */
export async function skipOnboarding(root: ReactTestInstance) {
  const skip = findNative(root, 'onboarding.skip')[0];
  if (skip) await press(skip);
}
