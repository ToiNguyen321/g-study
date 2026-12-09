import { AppState } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { act, create } from 'react-test-renderer';
import type { StudyState } from '@/domain/entities/review/study';
import { reviewActivity } from '@/infrastructure/media/review-activity';
import { useReviewActivity } from '../use-review-activity';
jest.mock('@/infrastructure/media/review-activity', () => ({
  reviewActivity: { update: jest.fn(async () => 'updated') },
}));
const initial: StudyState = {
  session: {
    id: 'session',
    status: 'active',
    contentVersion: null,
    currentItemId: null,
    shuffleSeed: null,
    mode: 'scheduled',
    reveal: 'quick',
    direction: 'targetToExplanation',
    filter: 'due_and_new',
    limit: null,
  },
  current: null,
  waitingUntil: '2026-12-08T12:00:00Z',
  waitingCount: 2,
  totals: 3,
  reviewed: 1,
  skipped: 0,
  ratings: { again: 0, hard: 0, good: 1, easy: 0 },
  forgotten: 0,
  undoAvailable: true,
};
function Harness({
  state,
  focused = true,
  scopeKey = 'owner:profile',
}: {
  state: StudyState | null;
  focused?: boolean;
  scopeKey?: string;
}) {
  useReviewActivity(state, focused, 'vi', scopeKey);
  return null;
}
it('projects committed counts including undo, then ends on completion and navigation exit', async () => {
  let renderer!: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(<Harness state={null} />);
  });
  expect(reviewActivity.update).not.toHaveBeenCalled();
  await act(async () => renderer.update(<Harness state={initial} />));
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: true, reviewed: 1, total: 3 }),
  );
  await act(async () =>
    renderer.update(<Harness state={{ ...initial, reviewed: 0 }} />),
  );
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: true, reviewed: 0 }),
  );
  await act(async () =>
    renderer.update(
      <Harness state={{ ...initial, waitingUntil: null, waitingCount: 0 }} />,
    ),
  );
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: false }),
  );
  await act(async () =>
    renderer.update(<Harness state={initial} focused={false} />),
  );
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ sessionId: 'session', active: false }),
  );
  await act(async () => renderer.unmount());
});

it('ends on workspace replacement and never reassigns the old session to the new owner', async () => {
  jest.mocked(reviewActivity.update).mockClear();
  let renderer!: ReturnType<typeof create>;
  await act(async () => {
    renderer = create(<Harness state={initial} />);
  });
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: true }),
  );
  await act(async () =>
    renderer.update(<Harness state={initial} scopeKey="new:profile" />),
  );
  expect(reviewActivity.update).toHaveBeenLastCalledWith(
    expect.objectContaining({ active: false }),
  );
  const calls = jest.mocked(reviewActivity.update).mock.calls.length;
  await act(async () =>
    renderer.update(
      <Harness state={{ ...initial, reviewed: 2 }} scopeKey="new:profile" />,
    ),
  );
  expect(reviewActivity.update).toHaveBeenCalledTimes(calls);
  await act(async () => renderer.unmount());
});

it('keeps the activity while backgrounded and refreshes progress when returning', async () => {
  jest.mocked(reviewActivity.update).mockClear();
  let listener!: (phase: AppStateStatus) => void;
  const subscription = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_event, callback) => {
      listener = callback;
      return { remove: jest.fn() };
    });
  let renderer!: ReturnType<typeof create>;
  try {
    await act(async () => {
      renderer = create(<Harness state={initial} />);
    });
    const calls = jest.mocked(reviewActivity.update).mock.calls.length;
    await act(async () => listener('background'));
    expect(reviewActivity.update).toHaveBeenCalledTimes(calls);
    await act(async () => listener('active'));
    expect(reviewActivity.update).toHaveBeenCalledTimes(calls + 1);
    expect(reviewActivity.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ active: true, reviewed: 1 }),
    );
  } finally {
    await act(async () => renderer.unmount());
    subscription.mockRestore();
  }
});
