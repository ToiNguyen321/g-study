import { act } from 'react-test-renderer';
import { OverlayProvider } from '@/presentation/components/overlay-host';
import type { OverlayHandle } from '@/presentation/components/overlay-host/hook';
import { useOverlays } from '@/presentation/components/overlay-host/hook';
import { Button } from '@/presentation/components/button';
import { StartupUpdateToast } from '../startup-toast';
import { findNative, press, render } from '../../../../../test-utils/render';

const open = jest.fn();
function toastContent(handle: OverlayHandle) {
  return (
    <StartupUpdateToast
      title="Học liệu mới"
      message="20 bộ từ mới để bạn khám phá."
      icon="bookOpen"
      onOpen={() => {
        handle.dismiss();
        open();
      }}
    />
  );
}
function Launcher() {
  const { showToast } = useOverlays();
  return (
    <Button
      t18n="updates.view"
      testID="preview.open"
      onPress={() => showToast(toastContent)}
    />
  );
}
afterEach(() => {
  jest.useRealTimers();
  open.mockReset();
});

test('the whole notification body is accessible and opens its destination; early dismiss and five-second expiry keep the screen usable', async () => {
  jest.useFakeTimers();
  const root = await render(
    <OverlayProvider>
      <Launcher />
    </OverlayProvider>,
  );
  await press(findNative(root, 'preview.open')[0]);
  const target = findNative(root, 'updates.startup.open')[0];
  expect(target.props.accessibilityRole).toBe('button');
  expect(target.props.accessibilityLabel).toContain('20 bộ từ mới');
  expect(findNative(root, 'updates.startup.title')[0].props.children).toBe(
    'Học liệu mới',
  );
  await press(target);
  expect(open).toHaveBeenCalledTimes(1);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(0);
  await press(findNative(root, 'preview.open')[0]);
  await act(async () => {
    jest.advanceTimersByTime(4999);
  });
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(0);
  await press(findNative(root, 'preview.open')[0]);
  await press(findNative(root, 'app.feedback.dismiss')[0]);
  expect(findNative(root, 'updates.startup.toast')).toHaveLength(0);
  expect(findNative(root, 'preview.open')).toHaveLength(1);
  expect(open).toHaveBeenCalledTimes(1);
});
