import { AccessibilityInfo } from 'react-native';
import { act } from 'react-test-renderer';

import { Text } from '@/presentation/components/text';
import { DownloadProgressIndicator } from '../index';
import { findNative, render, unmount } from '../../../../../test-utils/render';

test('translation pending progress keeps task elapsed time across close/reopen without fake percentages', async () => {
  jest.useFakeTimers();
  const reduced = jest
    .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
    .mockResolvedValue(true);
  try {
    const startedAt = Date.now() - 65_000;
    const screen = () => (
      <DownloadProgressIndicator
        progress={null}
        startedAt={startedAt}
        indeterminate
        testID="translationProgress"
      />
    );
    const first = await render(screen());
    expect(first.findAllByType(Text).map(n => n.props.children)).toContain(
      'Thời gian chờ: 1:05',
    );
    const bar = findNative(first, 'translationProgress.pendingBar')[0];
    expect(bar.props.accessibilityState).toEqual({ busy: true });
    expect(bar.props.accessibilityValue).toBeUndefined();
    await unmount(first);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20_000);
    });
    const reopened = await render(screen());
    expect(reopened.findAllByType(Text).map(n => n.props.children)).toContain(
      'Thời gian chờ: 1:25',
    );
    await unmount(reopened);
  } finally {
    reduced.mockRestore();
    jest.useRealTimers();
  }
});

test('other consumers retain their existing unknown-progress presentation', async () => {
  const root = await render(
    <DownloadProgressIndicator progress={null} testID="otherProgress" />,
  );
  expect(findNative(root, 'otherProgress.pendingBar')).toHaveLength(0);
  expect(findNative(root, 'otherProgress')).toHaveLength(1);
});
